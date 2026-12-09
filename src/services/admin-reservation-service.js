import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { USER_ROLES } from "../constants/user-roles.js";
import { ForbiddenError } from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { paymentRepository as defaultPaymentRepository } from "../repositories/payment-repository.js";
import { reservationRepository as defaultReservationRepository } from "../repositories/reservation-repository.js";
import { toDecimalString } from "../utils/money.js";
import {
    reservationService as defaultReservationService,
    toReservationSummary,
} from "./reservation-service.js";

function assertAdmin(user) {
    if (user.role !== USER_ROLES.ADMIN) {
        throw new ForbiddenError(
            "Você não tem permissão para acessar este recurso.",
        );
    }
}

function toCustomer(user) {
    return { id: user.id, name: user.name, email: user.email };
}

export function presentAdminReservationSummary(reservation) {
    return {
        ...toReservationSummary(reservation),
        customer: toCustomer(reservation.user),
    };
}

function presentReservationRefund(refund) {
    return {
        id: refund.id,
        reservationRoomId: refund.reservationRoomId,
        roomNumber: refund.reservationRoom.roomNumberSnapshot,
        amount: toDecimalString(refund.amount),
        status: refund.status,
        createdAt: refund.createdAt.toISOString(),
        updatedAt: refund.updatedAt.toISOString(),
    };
}

export function presentReservationPayment(payment) {
    return {
        id: payment.id,
        method: payment.method,
        status: payment.status,
        amount: toDecimalString(payment.amount),
        installments: payment.installments,
        createdAt: payment.createdAt.toISOString(),
        updatedAt: payment.updatedAt.toISOString(),
        refunds: payment.refunds.map(presentReservationRefund),
    };
}

export function createAdminReservationService({
    reservationRepository = defaultReservationRepository,
    paymentRepository = defaultPaymentRepository,
    reservationService = defaultReservationService,
} = {}) {
    async function listReservations(
        admin,
        { status, code, page = 1, pageSize = DEFAULT_PAGE_SIZE } = {},
    ) {
        assertAdmin(admin);
        const filters = { status, code };
        const [reservations, total] = await Promise.all([
            reservationRepository.listForAdmin(
                filters,
                getSkipTake({ page, pageSize }),
            ),
            reservationRepository.countForAdmin(filters),
        ]);
        return {
            items: reservations.map(presentAdminReservationSummary),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    async function getReservation(admin, reservationId) {
        assertAdmin(admin);
        const reservation = await reservationService.getReservation(
            admin,
            reservationId,
        );
        const [owner, payments] = await Promise.all([
            reservationRepository.findCustomer(reservationId),
            paymentRepository.listByReservationForAdmin(reservationId),
        ]);
        return {
            reservation,
            customer: owner ? toCustomer(owner.user) : null,
            payments: payments.map(presentReservationPayment),
        };
    }

    return Object.freeze({ listReservations, getReservation });
}

export const adminReservationService = createAdminReservationService();
