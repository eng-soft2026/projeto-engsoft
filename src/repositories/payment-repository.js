import { PAYMENT_STATUSES } from "../constants/payment.js";
import { getPrisma } from "../lib/prisma.js";

const PAYMENT_FIELDS = Object.freeze({
    id: true,
    reservationId: true,
    method: true,
    status: true,
    amount: true,
    installments: true,
    stripePaymentIntentId: true,
});

const OPEN_STATUSES = [PAYMENT_STATUSES.PENDING, PAYMENT_STATUSES.PROCESSING];

export function createPaymentRepository(getClient = getPrisma) {
    async function updateIfPending(id, data, client) {
        const { count } = await client.payment.updateMany({
            where: { id, status: PAYMENT_STATUSES.PENDING },
            data,
        });
        return count > 0;
    }

    return Object.freeze({
        listOpen(reservationId, client = getClient()) {
            return client.payment.findMany({
                where: { reservationId, status: { in: OPEN_STATUSES } },
                select: PAYMENT_FIELDS,
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            });
        },

        createPending(
            { reservationId, method, installments, amount },
            client = getClient(),
        ) {
            return client.payment.create({
                data: {
                    reservationId,
                    method,
                    installments,
                    amount,
                    status: PAYMENT_STATUSES.PENDING,
                },
                select: PAYMENT_FIELDS,
            });
        },

        attachIntentIfPending(id, intentId, client = getClient()) {
            return updateIfPending(
                id,
                { stripePaymentIntentId: intentId },
                client,
            );
        },

        markCancelledIfPending(id, client = getClient()) {
            return updateIfPending(
                id,
                { status: PAYMENT_STATUSES.CANCELLED },
                client,
            );
        },

        markFailedIfPending(id, client = getClient()) {
            return updateIfPending(
                id,
                { status: PAYMENT_STATUSES.FAILED },
                client,
            );
        },
    });
}

export const paymentRepository = createPaymentRepository();
