import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../constants/reservation-statuses.js";
import { ConflictError } from "../lib/errors.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import {
    appMetrics as defaultMetrics,
    RESERVATION_METRIC_EVENTS,
} from "../lib/metrics.js";
import { isUniqueConstraintViolation } from "../lib/prisma-errors.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import {
    buildPaymentConfirmedEvent,
    buildPaymentFailedEvent,
    noopPaymentEventPublisher,
} from "../modules/payments/payment-events.js";
import {
    isReservationSettledBy,
    listFullRefunds,
} from "../modules/payments/payment-rules.js";
import {
    PAYMENT_WEBHOOK_TYPES,
    stripeGateway as defaultStripeGateway,
} from "../modules/payments/stripe-gateway.js";
import { paymentRepository as defaultPaymentRepository } from "../repositories/payment-repository.js";
import { refundRepository as defaultRefundRepository } from "../repositories/refund-repository.js";
import { reservationRepository as defaultReservationRepository } from "../repositories/reservation-repository.js";
import { stripeWebhookEventRepository as defaultStripeWebhookEventRepository } from "../repositories/stripe-webhook-event-repository.js";
import { availabilityService as defaultAvailabilityService } from "./availability-service.js";
import { noopRefundService, refundService } from "./refund-service.js";
import { overbookingService as defaultOverbookingService } from "./overbooking-service.js";

export const WEBHOOK_OUTCOMES = Object.freeze({
    IGNORED: "IGNORED",
    DUPLICATE: "DUPLICATE",
    UNCHANGED: "UNCHANGED",
    CONFIRMED: "CONFIRMED",
    REFUND_REQUESTED: "REFUND_REQUESTED",
    FAILED: "FAILED",
});

class DuplicateWebhookEventError extends Error {}

export function createPaymentWebhookService({
    stripeGateway = defaultStripeGateway,
    stripeWebhookEventRepository = defaultStripeWebhookEventRepository,
    paymentRepository = defaultPaymentRepository,
    refundRepository = defaultRefundRepository,
    reservationRepository = defaultReservationRepository,
    availabilityService = defaultAvailabilityService,
    overbookingService = defaultOverbookingService,
    transactionRunner = defaultTransactionRunner,
    paymentEvents = noopPaymentEventPublisher,
    refunds = noopRefundService,
    clock = () => new Date(),
    logger = defaultLogger,
    metrics = defaultMetrics,
} = {}) {
    async function recordEvent(event, client) {
        try {
            await stripeWebhookEventRepository.createProcessed(
                {
                    stripeEventId: event.id,
                    type: event.type,
                    payload: event.payload,
                    processedAt: clock(),
                },
                client,
            );
        } catch (error) {
            throw isUniqueConstraintViolation(error)
                ? new DuplicateWebhookEventError()
                : error;
        }
    }

    async function areRoomsStillAvailable(reservation, client) {
        const roomIds = reservation.rooms
            .filter(
                ({ status }) =>
                    status === RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
            )
            .map(({ roomId }) => roomId);
        try {
            await availabilityService.assertRoomsAvailable(
                roomIds,
                {
                    checkIn: reservation.checkIn,
                    checkOut: reservation.checkOut,
                },
                client,
                { excludeReservationId: reservation.id },
            );
            return true;
        } catch (error) {
            if (error instanceof ConflictError) {
                return false;
            }
            throw error;
        }
    }

    async function confirmReservation(reservationId, client) {
        await reservationRepository.updateStatusIfCurrent(
            reservationId,
            RESERVATION_STATUSES.PENDING_PAYMENT,
            RESERVATION_STATUSES.CONFIRMED,
            client,
        );
        await reservationRepository.updateRoomsStatus(
            reservationId,
            RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
            RESERVATION_ROOM_STATUSES.CONFIRMED,
            client,
        );
    }

    function settlePayment(event, payment) {
        const { reservationId } = payment;
        return transactionRunner.run(async (client) => {
            await overbookingService.lockUnit(payment.unitId, client);
            await reservationRepository.lockForUpdate(reservationId, client);
            await recordEvent(event, client);
            const isNewlyPaid = await paymentRepository.markPaidIfUnpaid(
                payment.id,
                client,
            );
            if (!isNewlyPaid) {
                return { outcome: WEBHOOK_OUTCOMES.UNCHANGED };
            }
            const reservation = await reservationRepository.findForSettlement(
                reservationId,
                client,
            );
            const isConfirmable =
                isReservationSettledBy(payment, reservation, clock()) &&
                (await areRoomsStillAvailable(reservation, client));
            if (isConfirmable) {
                await confirmReservation(reservationId, client);
                return { outcome: WEBHOOK_OUTCOMES.CONFIRMED };
            }
            const refundIds = await refundRepository.createRequested(
                listFullRefunds(payment, reservation.rooms),
                client,
            );
            return { outcome: WEBHOOK_OUTCOMES.REFUND_REQUESTED, refundIds };
        });
    }

    function failPayment(event, payment) {
        return transactionRunner.run(async (client) => {
            await recordEvent(event, client);
            const isFailed = await paymentRepository.markFailedIfPending(
                payment.id,
                client,
            );
            return isFailed
                ? WEBHOOK_OUTCOMES.FAILED
                : WEBHOOK_OUTCOMES.UNCHANGED;
        });
    }

    async function cancelRefusedIntent(payment) {
        try {
            await stripeGateway.cancelIntent(payment.stripePaymentIntentId);
        } catch (error) {
            logger.warn("Refused payment intent not cancelled", {
                paymentId: payment.id,
                error: serializeError(error),
            });
        }
    }

    async function publishEvent(event) {
        try {
            await paymentEvents.publish(event);
        } catch (error) {
            logger.error("Failed to publish payment event", {
                type: event.type,
                error: serializeError(error),
            });
        }
    }

    function buildEventData(payment) {
        return {
            paymentId: payment.id,
            reservationId: payment.reservationId,
            userId: payment.userId,
            code: payment.reservationCode,
            occurredAt: clock(),
        };
    }

    async function handleSucceeded(event, payment) {
        const { outcome, refundIds } = await settlePayment(event, payment);
        if (outcome === WEBHOOK_OUTCOMES.REFUND_REQUESTED) {
            await refunds.dispatchRefunds(refundIds);
        }
        if (outcome === WEBHOOK_OUTCOMES.CONFIRMED) {
            metrics.recordReservations(RESERVATION_METRIC_EVENTS.CONFIRMED);
            await publishEvent(
                buildPaymentConfirmedEvent(buildEventData(payment)),
            );
        }
        return outcome;
    }

    async function handleFailed(event, payment) {
        const outcome = await failPayment(event, payment);
        if (outcome === WEBHOOK_OUTCOMES.FAILED) {
            await cancelRefusedIntent(payment);
            await publishEvent(
                buildPaymentFailedEvent(buildEventData(payment)),
            );
        }
        return outcome;
    }

    const handlersByType = new Map([
        [PAYMENT_WEBHOOK_TYPES.SUCCEEDED, handleSucceeded],
        [PAYMENT_WEBHOOK_TYPES.FAILED, handleFailed],
    ]);

    async function runHandler(event) {
        const handle = handlersByType.get(event.type);
        if (!handle) {
            return WEBHOOK_OUTCOMES.IGNORED;
        }
        const payment = await paymentRepository.findByIntentId(event.intentId);
        if (!payment) {
            logger.warn("Payment webhook for an unknown payment", {
                eventId: event.id,
                type: event.type,
            });
            return WEBHOOK_OUTCOMES.IGNORED;
        }
        try {
            return await handle(event, payment);
        } catch (error) {
            if (error instanceof DuplicateWebhookEventError) {
                return WEBHOOK_OUTCOMES.DUPLICATE;
            }
            throw error;
        }
    }

    return Object.freeze({
        async processWebhook(rawBody, signature) {
            const event = stripeGateway.parseWebhookEvent(rawBody, signature);
            const outcome = await runHandler(event);
            logger.info("Payment webhook handled", {
                eventId: event.id,
                type: event.type,
                outcome,
            });
            return { outcome };
        },
    });
}

export const paymentWebhookService = createPaymentWebhookService({
    refunds: refundService,
});
