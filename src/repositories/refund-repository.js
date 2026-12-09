import { randomUUID } from "node:crypto";
import { REFUND_STATUSES } from "../constants/payment.js";
import { getPrisma } from "../lib/prisma.js";

const REFUND_PROCESSING_FIELDS = Object.freeze({
    id: true,
    status: true,
    amount: true,
    reservationRoomId: true,
    payment: {
        select: {
            id: true,
            stripePaymentIntentId: true,
            reservationId: true,
            reservation: { select: { userId: true } },
        },
    },
});

const PROCESSABLE_STATUSES = [
    REFUND_STATUSES.REQUESTED,
    REFUND_STATUSES.PROCESSING,
    REFUND_STATUSES.FAILED,
];

export function createRefundRepository(
    getClient = getPrisma,
    generateId = randomUUID,
) {
    async function updateIfIn(id, statuses, data, client) {
        const { count } = await client.refund.updateMany({
            where: { id, status: { in: statuses } },
            data,
        });
        return count > 0;
    }

    return Object.freeze({
        async createRequested(refunds, client = getClient()) {
            const data = refunds.map(
                ({ paymentId, reservationRoomId, amount }) => ({
                    id: generateId(),
                    paymentId,
                    reservationRoomId,
                    amount,
                    status: REFUND_STATUSES.REQUESTED,
                }),
            );
            if (data.length === 0) {
                return [];
            }
            await client.refund.createMany({ data });
            return data.map(({ id }) => id);
        },

        async findForProcessing(id, client = getClient()) {
            const found = await client.refund.findUnique({
                where: { id },
                select: REFUND_PROCESSING_FIELDS,
            });
            if (!found) {
                return null;
            }
            const { payment, ...refund } = found;
            return {
                ...refund,
                paymentId: payment.id,
                intentId: payment.stripePaymentIntentId,
                reservationId: payment.reservationId,
                userId: payment.reservation.userId,
            };
        },

        markProcessingIfOpen(id, client = getClient()) {
            return updateIfIn(
                id,
                PROCESSABLE_STATUSES,
                { status: REFUND_STATUSES.PROCESSING },
                client,
            );
        },

        markCompletedIfOpen(id, stripeRefundId, client = getClient()) {
            return updateIfIn(
                id,
                PROCESSABLE_STATUSES,
                { status: REFUND_STATUSES.COMPLETED, stripeRefundId },
                client,
            );
        },

        markFailedIfOpen(id, client = getClient()) {
            return updateIfIn(
                id,
                [REFUND_STATUSES.REQUESTED, REFUND_STATUSES.PROCESSING],
                { status: REFUND_STATUSES.FAILED },
                client,
            );
        },

        async listRequestedIds({ createdBefore, take }, client = getClient()) {
            const refunds = await client.refund.findMany({
                where: {
                    status: REFUND_STATUSES.REQUESTED,
                    createdAt: { lt: createdBefore },
                },
                select: { id: true },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                take,
            });
            return refunds.map(({ id }) => id);
        },
    });
}

export const refundRepository = createRefundRepository();
