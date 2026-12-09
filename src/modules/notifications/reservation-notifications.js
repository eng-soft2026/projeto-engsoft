import { EMAIL_TEMPLATES } from "../../constants/email.js";
import { RESERVATION_STATUSES } from "../../constants/reservation-statuses.js";
import { USER_ROLES } from "../../constants/user-roles.js";
import {
    dateToCalendarDate,
    formatCalendarDate,
} from "../../utils/calendar-date.js";
import { toDecimalString } from "../../utils/money.js";
import { RESERVATION_CHANGE_TYPES } from "../reservations/change-rules.js";
import { RESERVATION_EVENT_TYPES } from "../reservations/reservation-events.js";
import { NOTIFICATION_AUDIENCES } from "./notification-audiences.js";
import { REFUND_STATUSES } from "../../constants/payment.js";
import {
    buildReservationDetails,
    formatAmount,
} from "./templates/email-fields.js";

const ADMIN_HOME_PATH = "/admin";

const CANCELLED_BY_FOR_CUSTOMER = Object.freeze({
    [USER_ROLES.CUSTOMER]: "por você",
    [USER_ROLES.MANAGER]: "pelo hotel",
    [USER_ROLES.ADMIN]: "pela administração",
});

const CANCELLED_BY_FOR_MANAGER = Object.freeze({
    [USER_ROLES.CUSTOMER]: "pelo cliente",
    [USER_ROLES.MANAGER]: "pelo hotel",
    [USER_ROLES.ADMIN]: "pela administração",
});

export function buildReservationSummary(reservation, hotel) {
    return {
        id: reservation.id,
        code: reservation.code,
        hotelName: hotel.name,
        checkIn: dateToCalendarDate(reservation.checkIn),
        checkOut: dateToCalendarDate(reservation.checkOut),
        totalPrice: toDecimalString(reservation.totalAmount),
    };
}

function buildManagerReservationPath(reservationId) {
    return `/manager/reservations/${reservationId}`;
}

function buildManagerAlert(summary, { title, message, details = [] }) {
    return {
        audience: NOTIFICATION_AUDIENCES.HOTEL_MANAGERS,
        title,
        message,
        email: {
            template: EMAIL_TEMPLATES.MANAGER_ALERT,
            data: {
                title,
                message,
                details: [...buildReservationDetails(summary), ...details],
                path: buildManagerReservationPath(summary.id),
            },
        },
    };
}

function buildReasonDetails(reason) {
    return reason ? [{ label: "Motivo", value: reason }] : [];
}

function buildCreatedNotifications({ summary, holdExpiresAt }) {
    const customerEmail = holdExpiresAt
        ? {
              template: EMAIL_TEMPLATES.RESERVATION_CREATED,
              data: {
                  reservation: summary,
                  holdExpiresAt: holdExpiresAt.toISOString(),
              },
          }
        : null;
    return [
        {
            audience: NOTIFICATION_AUDIENCES.CUSTOMER,
            title: "Reserva criada",
            message: `A reserva ${summary.code} no ${summary.hotelName} foi criada. Conclua o pagamento para garanti-la.`,
            email: customerEmail,
        },
        buildManagerAlert(summary, {
            title: "Nova reserva",
            message: `Nova reserva ${summary.code} no ${summary.hotelName}, de ${formatCalendarDate(summary.checkIn)} a ${formatCalendarDate(summary.checkOut)}.`,
        }),
    ];
}

function describeCancellation(event, summary, cancelledBy) {
    const isWholeReservation =
        event.reservationStatus === RESERVATION_STATUSES.CANCELLED;
    return isWholeReservation
        ? {
              title: "Reserva cancelada",
              message: `A reserva ${summary.code} no ${summary.hotelName} foi cancelada ${cancelledBy}.`,
          }
        : {
              title: "Quarto cancelado",
              message: `Um quarto da reserva ${summary.code} no ${summary.hotelName} foi cancelado ${cancelledBy}.`,
          };
}

function buildRoomCancelledNotifications({ summary, event }) {
    const customerText = describeCancellation(
        event,
        summary,
        CANCELLED_BY_FOR_CUSTOMER[event.cancelledByRole],
    );
    const managerText = describeCancellation(
        event,
        summary,
        CANCELLED_BY_FOR_MANAGER[event.cancelledByRole],
    );
    return [
        {
            audience: NOTIFICATION_AUDIENCES.CUSTOMER,
            ...customerText,
            email: {
                template: EMAIL_TEMPLATES.RESERVATION_CANCELLED,
                data: { reservation: summary, reason: event.reason },
            },
        },
        buildManagerAlert(summary, {
            ...managerText,
            details: buildReasonDetails(event.reason),
        }),
    ];
}

function describeChange(event, summary) {
    return event.changeType === RESERVATION_CHANGE_TYPES.STAY
        ? `A estadia da reserva ${summary.code} no ${summary.hotelName} foi alterada.`
        : `Os hóspedes da reserva ${summary.code} no ${summary.hotelName} foram alterados.`;
}

function buildChangedNotifications({ summary, event }) {
    const message = describeChange(event, summary);
    const isPaymentPending =
        event.reservationStatus === RESERVATION_STATUSES.PENDING_PAYMENT;
    return [
        {
            audience: NOTIFICATION_AUDIENCES.CUSTOMER,
            title: "Reserva alterada",
            message: isPaymentPending
                ? `${message} Conclua o pagamento da nova estadia.`
                : message,
            email: {
                template: EMAIL_TEMPLATES.RESERVATION_CHANGED,
                data: { reservation: summary },
            },
        },
        buildManagerAlert(summary, { title: "Reserva alterada", message }),
    ];
}

function formatNightCount(count) {
    return count === 1 ? "1 noite" : `${count} noites`;
}

function buildOverbookingNotifications({ summary, event, unit }) {
    const title = "Limite de overbooking atingido";
    const message = `A unidade ${unit.name} do ${summary.hotelName} atingiu o limite de overbooking em ${formatNightCount(event.nights.length)} com a reserva ${summary.code}.`;
    const details = [
        { label: "Hotel", value: summary.hotelName },
        { label: "Unidade", value: unit.name },
        {
            label: "Noites",
            value: event.nights
                .map((night) => formatCalendarDate(night))
                .join(", "),
        },
        { label: "Reserva", value: summary.code },
    ];
    return [
        {
            audience: NOTIFICATION_AUDIENCES.HOTEL_MANAGERS,
            title,
            message,
            email: {
                template: EMAIL_TEMPLATES.MANAGER_ALERT,
                data: {
                    title,
                    message,
                    details,
                    path: buildManagerReservationPath(summary.id),
                },
            },
        },
        {
            audience: NOTIFICATION_AUDIENCES.ADMINS,
            title,
            message,
            email: {
                template: EMAIL_TEMPLATES.ADMIN_ALERT,
                data: { title, message, details, path: ADMIN_HOME_PATH },
            },
        },
    ];
}

const RESERVATION_NOTIFICATION_BUILDERS = Object.freeze({
    [RESERVATION_EVENT_TYPES.CREATED]: buildCreatedNotifications,
    [RESERVATION_EVENT_TYPES.ROOM_CANCELLED]: buildRoomCancelledNotifications,
    [RESERVATION_EVENT_TYPES.CHANGED]: buildChangedNotifications,
    [RESERVATION_EVENT_TYPES.OVERBOOKING_LIMIT_REACHED]:
        buildOverbookingNotifications,
});

export function hasReservationNotifications(eventType) {
    return Object.hasOwn(RESERVATION_NOTIFICATION_BUILDERS, eventType);
}

export function buildReservationNotifications({ event, reservation, unit }) {
    const summary = buildReservationSummary(reservation, unit.hotel);
    return RESERVATION_NOTIFICATION_BUILDERS[event.type]({
        summary,
        event,
        unit,
        holdExpiresAt: reservation.holdExpiresAt,
    });
}

export function buildReviewRepliedNotifications(reply) {
    return [
        {
            audience: NOTIFICATION_AUDIENCES.CUSTOMER,
            title: "Sua avaliação recebeu uma resposta",
            message: `${reply.hotel.name} respondeu à sua avaliação.`,
            email: {
                template: EMAIL_TEMPLATES.REVIEW_REPLIED,
                data: {
                    reservationId: reply.reservationId,
                    hotelName: reply.hotel.name,
                    reply: reply.content,
                },
            },
        },
    ];
}

const REFUND_TEXTS = Object.freeze({
    [REFUND_STATUSES.COMPLETED]: {
        title: "Reembolso concluído",
        describe: (code, amount) =>
            `O reembolso de ${amount} da reserva ${code} foi concluído.`,
    },
    [REFUND_STATUSES.FAILED]: {
        title: "Reembolso não concluído",
        describe: (code, amount) =>
            `Não foi possível concluir o reembolso de ${amount} da reserva ${code}.`,
    },
});

function buildRefundFailedAdminAlert(event, reservation, title, message) {
    return {
        audience: NOTIFICATION_AUDIENCES.ADMINS,
        title,
        message,
        email: {
            template: EMAIL_TEMPLATES.ADMIN_ALERT,
            data: {
                title,
                message,
                details: [
                    { label: "Reserva", value: reservation.code },
                    { label: "Valor", value: formatAmount(event.amount) },
                    { label: "Reembolso", value: event.refundId },
                ],
                path: ADMIN_HOME_PATH,
            },
        },
    };
}

export function buildRefundUpdatedNotifications({ event, reservation }) {
    const { title, describe } = REFUND_TEXTS[event.status];
    const message = describe(reservation.code, formatAmount(event.amount));
    const customer = {
        audience: NOTIFICATION_AUDIENCES.CUSTOMER,
        title,
        message,
        email: {
            template: EMAIL_TEMPLATES.REFUND_UPDATED,
            data: {
                reservationId: reservation.id,
                reservationCode: reservation.code,
                amount: event.amount,
                status: event.status,
            },
        },
    };
    if (event.status !== REFUND_STATUSES.FAILED) {
        return [customer];
    }
    return [
        customer,
        buildRefundFailedAdminAlert(event, reservation, title, message),
    ];
}
