import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { USER_ROLES } from "../constants/user-roles.js";
import { ForbiddenError } from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { paymentRepository as defaultPaymentRepository } from "../repositories/payment-repository.js";
import { refundRepository as defaultRefundRepository } from "../repositories/refund-repository.js";
import { toDecimalString } from "../utils/money.js";

function assertAdmin(user) {
    if (user.role !== USER_ROLES.ADMIN) {
        throw new ForbiddenError(
            "Você não tem permissão para acessar este recurso.",
        );
    }
}

export function presentAdminPayment(payment) {
    return {
        id: payment.id,
        method: payment.method,
        status: payment.status,
        amount: toDecimalString(payment.amount),
        installments: payment.installments,
        refundCount: payment._count.refunds,
        reservation: {
            id: payment.reservation.id,
            code: payment.reservation.code,
            status: payment.reservation.status,
        },
        createdAt: payment.createdAt.toISOString(),
        updatedAt: payment.updatedAt.toISOString(),
    };
}

export function presentAdminRefund(refund) {
    const { reservationRoom } = refund;
    return {
        id: refund.id,
        paymentId: refund.paymentId,
        paymentMethod: refund.payment.method,
        reservationRoomId: refund.reservationRoomId,
        amount: toDecimalString(refund.amount),
        status: refund.status,
        roomNumber: reservationRoom.roomNumberSnapshot,
        unitName: reservationRoom.unitNameSnapshot,
        hotel: reservationRoom.room.unit.hotel,
        reservation: {
            id: reservationRoom.reservation.id,
            code: reservationRoom.reservation.code,
        },
        createdAt: refund.createdAt.toISOString(),
        updatedAt: refund.updatedAt.toISOString(),
    };
}

async function listPage(repository, present, { status, page, pageSize }) {
    const filters = { status };
    const [records, total] = await Promise.all([
        repository.listForAdmin(filters, getSkipTake({ page, pageSize })),
        repository.countForAdmin(filters),
    ]);
    return {
        items: records.map(present),
        ...buildPageMeta({ page, pageSize, total }),
    };
}

export function createAdminPaymentService({
    paymentRepository = defaultPaymentRepository,
    refundRepository = defaultRefundRepository,
} = {}) {
    function listPayments(
        admin,
        { status, page = 1, pageSize = DEFAULT_PAGE_SIZE } = {},
    ) {
        assertAdmin(admin);
        return listPage(paymentRepository, presentAdminPayment, {
            status,
            page,
            pageSize,
        });
    }

    function listRefunds(
        admin,
        { status, page = 1, pageSize = DEFAULT_PAGE_SIZE } = {},
    ) {
        assertAdmin(admin);
        return listPage(refundRepository, presentAdminRefund, {
            status,
            page,
            pageSize,
        });
    }

    return Object.freeze({ listPayments, listRefunds });
}

export const adminPaymentService = createAdminPaymentService();
