import { REFUND_STATUSES } from "../constants/payment.js";
import { getPrisma } from "../lib/prisma.js";

export function createRefundRepository(getClient = getPrisma) {
    return Object.freeze({
        async createRequested(refunds, client = getClient()) {
            const { count } = await client.refund.createMany({
                data: refunds.map(
                    ({ paymentId, reservationRoomId, amount }) => ({
                        paymentId,
                        reservationRoomId,
                        amount,
                        status: REFUND_STATUSES.REQUESTED,
                    }),
                ),
            });
            return count;
        },
    });
}

export const refundRepository = createRefundRepository();
