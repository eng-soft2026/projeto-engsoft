import { PAYMENT_STATUSES } from "../constants/payment.js";
import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import {
    assertInstallmentsAllowed,
    assertReservationPayable,
    isSamePaymentRequest,
    resolvePaymentExpiresAt,
} from "../modules/payments/payment-rules.js";
import {
    PAYMENT_INTENT_STATUSES,
    PaymentRefusedError,
    stripeGateway as defaultStripeGateway,
} from "../modules/payments/stripe-gateway.js";
import { paymentRepository as defaultPaymentRepository } from "../repositories/payment-repository.js";
import { reservationRepository as defaultReservationRepository } from "../repositories/reservation-repository.js";
import { toDecimalString } from "../utils/money.js";

const MAX_CLAIM_ATTEMPTS = 3;

const UNDERWAY_INTENT_STATUSES = [
    PAYMENT_INTENT_STATUSES.PROCESSING,
    PAYMENT_INTENT_STATUSES.SUCCEEDED,
];

function createReservationNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.RESERVATION_NOT_FOUND,
        "Reserva não encontrada.",
    );
}

function createPaymentInProgressError() {
    return new ConflictError(
        ERROR_CODES.PAYMENT_IN_PROGRESS,
        "Já existe um pagamento em processamento para esta reserva.",
    );
}

function createPaymentFailedError() {
    return new ConflictError(
        ERROR_CODES.PAYMENT_FAILED,
        "Não foi possível iniciar o pagamento com esta forma. Escolha outra.",
    );
}

function toPublicPaymentIntent(payment, holdExpiresAt, intent) {
    return {
        id: payment.id,
        reservationId: payment.reservationId,
        method: payment.method,
        installments: payment.installments,
        amount: toDecimalString(payment.amount),
        status: payment.status,
        holdExpiresAt: holdExpiresAt.toISOString(),
        clientSecret: intent.clientSecret,
    };
}

export function createPaymentService({
    paymentRepository = defaultPaymentRepository,
    reservationRepository = defaultReservationRepository,
    stripeGateway = defaultStripeGateway,
    transactionRunner = defaultTransactionRunner,
    clock = () => new Date(),
    logger = defaultLogger,
} = {}) {
    function claimPayment(customer, { reservationId, method, installments }) {
        return transactionRunner.run(async (client) => {
            await reservationRepository.lockForUpdate(reservationId, client);
            const reservation = await reservationRepository.findForPayment(
                reservationId,
                client,
            );
            if (!reservation || reservation.userId !== customer.id) {
                throw createReservationNotFoundError();
            }
            const now = clock();
            assertReservationPayable(reservation, now);
            assertInstallmentsAllowed({
                method,
                installments,
                grossAmount: reservation.grossAmount,
            });

            const { holdExpiresAt, totalAmount: amount } = reservation;
            const expiresAt = resolvePaymentExpiresAt({
                method,
                holdExpiresAt,
                now,
            });
            const openPayments = await paymentRepository.listOpen(
                reservationId,
                client,
            );
            const isUnderway = openPayments.some(
                ({ status }) => status === PAYMENT_STATUSES.PROCESSING,
            );
            if (isUnderway) {
                throw createPaymentInProgressError();
            }
            const reusable = openPayments.find((payment) =>
                isSamePaymentRequest(payment, { method, installments, amount }),
            );
            const superseded = openPayments.filter(
                (payment) => payment !== reusable,
            );
            if (superseded.length > 0) {
                return { superseded };
            }
            const payment =
                reusable ??
                (await paymentRepository.createPending(
                    { reservationId, method, installments, amount },
                    client,
                ));
            return {
                payment,
                holdExpiresAt,
                expiresAt,
                isCreated: !reusable,
                superseded,
            };
        });
    }

    async function cancelPayment(payment) {
        if (payment.stripePaymentIntentId) {
            const intent = await stripeGateway.cancelIntent(
                payment.stripePaymentIntentId,
            );
            if (intent.status !== PAYMENT_INTENT_STATUSES.CANCELED) {
                throw createPaymentInProgressError();
            }
        }
        await paymentRepository.markCancelledIfPending(payment.id);
    }

    async function createIntentFor(payment, expiresAt) {
        try {
            return await stripeGateway.createIntent({
                paymentId: payment.id,
                reservationId: payment.reservationId,
                method: payment.method,
                amount: payment.amount,
                expiresAt,
            });
        } catch (error) {
            if (error instanceof PaymentRefusedError) {
                await paymentRepository.markFailedIfPending(payment.id);
                throw createPaymentFailedError();
            }
            throw error;
        }
    }

    async function openIntent(payment, expiresAt) {
        if (payment.stripePaymentIntentId) {
            return stripeGateway.retrieveIntent(payment.stripePaymentIntentId);
        }
        const intent = await createIntentFor(payment, expiresAt);
        const isAttached = await paymentRepository.attachIntentIfPending(
            payment.id,
            intent.id,
        );
        if (!isAttached) {
            await stripeGateway.cancelIntent(intent.id);
            throw createPaymentInProgressError();
        }
        return intent;
    }

    return Object.freeze({
        async cancelOpenPayments(reservationId) {
            for (const payment of await paymentRepository.listOpen(
                reservationId,
            )) {
                try {
                    await cancelPayment(payment);
                } catch (error) {
                    logger.warn("Open payment not cancelled", {
                        paymentId: payment.id,
                        reservationId,
                        error: serializeError(error),
                    });
                }
            }
        },

        async createIntent(customer, input) {
            for (let attempt = 0; attempt < MAX_CLAIM_ATTEMPTS; attempt += 1) {
                const claim = await claimPayment(customer, input);
                for (const payment of claim.superseded) {
                    await cancelPayment(payment);
                }
                if (!claim.payment) {
                    continue;
                }
                const intent = await openIntent(claim.payment, claim.expiresAt);
                if (UNDERWAY_INTENT_STATUSES.includes(intent.status)) {
                    throw createPaymentInProgressError();
                }
                if (intent.status !== PAYMENT_INTENT_STATUSES.CANCELED) {
                    return {
                        payment: toPublicPaymentIntent(
                            claim.payment,
                            claim.holdExpiresAt,
                            intent,
                        ),
                        isCreated: claim.isCreated,
                    };
                }
                await paymentRepository.markCancelledIfPending(
                    claim.payment.id,
                );
            }
            throw createPaymentInProgressError();
        },
    });
}

export const paymentService = createPaymentService();
