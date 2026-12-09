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

const PAYMENT_WEBHOOK_FIELDS = Object.freeze({
    ...PAYMENT_FIELDS,
    createdAt: true,
    reservation: {
        select: {
            userId: true,
            code: true,
            rooms: { select: { room: { select: { unitId: true } } }, take: 1 },
        },
    },
});

const ADMIN_PAYMENT_FIELDS = Object.freeze({
    id: true,
    reservationId: true,
    method: true,
    status: true,
    amount: true,
    installments: true,
    createdAt: true,
    updatedAt: true,
});

const ADMIN_PAYMENT_LIST_FIELDS = Object.freeze({
    ...ADMIN_PAYMENT_FIELDS,
    reservation: { select: { id: true, code: true, status: true } },
    _count: { select: { refunds: true } },
});

const ADMIN_RESERVATION_PAYMENT_FIELDS = Object.freeze({
    ...ADMIN_PAYMENT_FIELDS,
    refunds: {
        select: {
            id: true,
            reservationRoomId: true,
            amount: true,
            status: true,
            createdAt: true,
            updatedAt: true,
            reservationRoom: { select: { roomNumberSnapshot: true } },
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    },
});

const ADMIN_LIST_ORDER = Object.freeze([{ createdAt: "desc" }, { id: "desc" }]);

function buildAdminWhere({ status }) {
    return status ? { status } : {};
}

const UNPAID_STATUSES = [
    PAYMENT_STATUSES.PENDING,
    PAYMENT_STATUSES.PROCESSING,
    PAYMENT_STATUSES.FAILED,
    PAYMENT_STATUSES.CANCELLED,
];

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

        listPaidWithRefunds(reservationId, client = getClient()) {
            return client.payment.findMany({
                where: { reservationId, status: PAYMENT_STATUSES.PAID },
                select: {
                    id: true,
                    amount: true,
                    createdAt: true,
                    refunds: {
                        select: { reservationRoomId: true, amount: true },
                    },
                },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            });
        },

        listForAdmin(filters, { skip, take }, client = getClient()) {
            return client.payment.findMany({
                where: buildAdminWhere(filters),
                select: ADMIN_PAYMENT_LIST_FIELDS,
                orderBy: ADMIN_LIST_ORDER,
                skip,
                take,
            });
        },

        countForAdmin(filters, client = getClient()) {
            return client.payment.count({ where: buildAdminWhere(filters) });
        },

        listByReservationForAdmin(reservationId, client = getClient()) {
            return client.payment.findMany({
                where: { reservationId },
                select: ADMIN_RESERVATION_PAYMENT_FIELDS,
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            });
        },

        async findByIntentId(intentId, client = getClient()) {
            const found = await client.payment.findUnique({
                where: { stripePaymentIntentId: intentId },
                select: PAYMENT_WEBHOOK_FIELDS,
            });
            if (!found) {
                return null;
            }
            const { reservation, ...payment } = found;
            return {
                ...payment,
                userId: reservation.userId,
                reservationCode: reservation.code,
                unitId: reservation.rooms[0].room.unitId,
            };
        },

        async markPaidIfUnpaid(id, client = getClient()) {
            const { count } = await client.payment.updateMany({
                where: { id, status: { in: UNPAID_STATUSES } },
                data: { status: PAYMENT_STATUSES.PAID },
            });
            return count > 0;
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

        groupByStatus(client = getClient()) {
            return client.payment.groupBy({
                by: ["status"],
                _count: { _all: true },
            });
        },
    });
}

export const paymentRepository = createPaymentRepository();
