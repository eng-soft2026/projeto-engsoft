import { BUSINESS_TIME_ZONE } from "../../constants/time-zone.js";
import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../../constants/reservation-statuses.js";
import { paginationQuerySchema } from "../../schemas/pagination.js";
import {
    DEFAULT_RESERVATION_TAB,
    isHoldExpired,
    isReservationTab,
    RESERVATION_TABS,
} from "./reservation-tabs.js";

export const RESERVATIONS_PATH = "/reservations";

export const EXPIRED_HOLD_LABEL = "Pagamento expirado";

export const RESERVATION_TAB_OPTIONS = Object.freeze([
    Object.freeze({
        value: RESERVATION_TABS.UPCOMING,
        label: "Próximas",
        emptyTitle: "Nenhuma reserva próxima",
        emptyDescription:
            "Quando você reservar uma estadia, ela aparece aqui até o check-out.",
    }),
    Object.freeze({
        value: RESERVATION_TABS.PAST,
        label: "Passadas",
        emptyTitle: "Nenhuma reserva passada",
        emptyDescription: "Estadias concluídas aparecem aqui.",
    }),
    Object.freeze({
        value: RESERVATION_TABS.CANCELLED,
        label: "Canceladas",
        emptyTitle: "Nenhuma reserva cancelada",
        emptyDescription:
            "Reservas canceladas ou com pagamento expirado aparecem aqui.",
    }),
]);

const RESERVATION_STATUS_LABELS = Object.freeze({
    [RESERVATION_STATUSES.PENDING_PAYMENT]: "Aguardando pagamento",
    [RESERVATION_STATUSES.CONFIRMED]: "Confirmada",
    [RESERVATION_STATUSES.PARTIALLY_CANCELLED]: "Parcialmente cancelada",
    [RESERVATION_STATUSES.CANCELLED]: "Cancelada",
    [RESERVATION_STATUSES.COMPLETED]: "Concluída",
    [RESERVATION_STATUSES.NO_SHOW]: "Não comparecimento",
});

export const RESERVATION_STATUS_OPTIONS = Object.freeze(
    Object.entries(RESERVATION_STATUS_LABELS).map(([value, label]) =>
        Object.freeze({ value, label }),
    ),
);

const RESERVATION_STATUS_TONES = Object.freeze({
    [RESERVATION_STATUSES.PENDING_PAYMENT]: "warning",
    [RESERVATION_STATUSES.CONFIRMED]: "success",
    [RESERVATION_STATUSES.PARTIALLY_CANCELLED]: "info",
    [RESERVATION_STATUSES.CANCELLED]: "danger",
    [RESERVATION_STATUSES.COMPLETED]: "neutral",
    [RESERVATION_STATUSES.NO_SHOW]: "danger",
});

const RESERVATION_ROOM_STATUS_LABELS = Object.freeze({
    [RESERVATION_ROOM_STATUSES.PENDING_PAYMENT]: "Aguardando pagamento",
    [RESERVATION_ROOM_STATUSES.CONFIRMED]: "Confirmado",
    [RESERVATION_ROOM_STATUSES.CANCELLED]: "Cancelado",
    [RESERVATION_ROOM_STATUSES.COMPLETED]: "Concluído",
    [RESERVATION_ROOM_STATUSES.NO_SHOW]: "Não comparecimento",
});

const ACTIVE_STATUSES = Object.freeze([
    RESERVATION_STATUSES.PENDING_PAYMENT,
    RESERVATION_STATUSES.CONFIRMED,
    RESERVATION_STATUSES.PARTIALLY_CANCELLED,
]);

const DATE_TIME_FORMAT = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: BUSINESS_TIME_ZONE,
});

export function getReservationStatusLabel(reservation, now) {
    if (isHoldExpired(reservation, now)) {
        return EXPIRED_HOLD_LABEL;
    }
    return RESERVATION_STATUS_LABELS[reservation.status] ?? reservation.status;
}

export function getReservationStatusTone(reservation, now) {
    if (isHoldExpired(reservation, now)) {
        return "neutral";
    }
    return RESERVATION_STATUS_TONES[reservation.status] ?? "neutral";
}

export function getReservationRoomStatusLabel(status) {
    return RESERVATION_ROOM_STATUS_LABELS[status] ?? status;
}

export function isReservationActive(reservation, now) {
    return (
        ACTIVE_STATUSES.includes(reservation.status) &&
        !isHoldExpired(reservation, now)
    );
}

export function formatRoomCount(roomCount) {
    return roomCount === 1 ? "1 quarto" : `${roomCount} quartos`;
}

export function formatDateTime(value) {
    return DATE_TIME_FORMAT.format(new Date(value));
}

export function describeCancellationPolicy(policy) {
    const deadline = formatDateTime(policy.refundDeadline);
    if (policy.isRefundable) {
        return `Cancelamento com reembolso integral até ${deadline} (24 horas antes do check-in). Depois disso, o cancelamento não tem reembolso.`;
    }
    return `O prazo de reembolso terminou em ${deadline} (24 horas antes do check-in). Um cancelamento agora não tem reembolso.`;
}

export function buildReservationsHref({ tab, page = 1 }) {
    const params = new URLSearchParams({ tab });
    if (page > 1) {
        params.set("page", String(page));
    }
    return `${RESERVATIONS_PATH}?${params}`;
}

export function buildReservationHref(reservationId) {
    return `${RESERVATIONS_PATH}/${reservationId}`;
}

export function parseReservationListQuery(query) {
    const tab = isReservationTab(query.tab)
        ? query.tab
        : DEFAULT_RESERVATION_TAB;
    const result = paginationQuerySchema.safeParse({ page: query.page });
    const pagination = result.success
        ? result.data
        : paginationQuerySchema.parse({});
    return { tab, ...pagination };
}
