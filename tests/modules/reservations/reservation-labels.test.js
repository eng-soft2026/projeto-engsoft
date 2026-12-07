import { describe, expect, it } from "vitest";
import { DEFAULT_PAGE_SIZE } from "../../../src/constants/pagination.js";
import { RESERVATION_STATUSES } from "../../../src/constants/reservation-statuses.js";
import {
    buildReservationHref,
    buildReservationsHref,
    describeCancellationPolicy,
    EXPIRED_HOLD_LABEL,
    formatDateTime,
    formatRoomCount,
    getReservationRoomStatusLabel,
    getReservationStatusLabel,
    getReservationStatusTone,
    isReservationActive,
    parseReservationListQuery,
    RESERVATION_STATUS_OPTIONS,
} from "../../../src/modules/reservations/reservation-labels.js";
import { RESERVATION_TABS } from "../../../src/modules/reservations/reservation-tabs.js";
import { formatPrice } from "../../../src/modules/room-types/room-type-labels.js";

const NOW = new Date("2026-12-06T15:00:00.000Z");

describe("reservation status labels", () => {
    it.each([
        [RESERVATION_STATUSES.CONFIRMED, "Confirmada", "success"],
        [
            RESERVATION_STATUSES.PARTIALLY_CANCELLED,
            "Parcialmente cancelada",
            "info",
        ],
        [RESERVATION_STATUSES.CANCELLED, "Cancelada", "danger"],
        [RESERVATION_STATUSES.COMPLETED, "Concluída", "neutral"],
        [RESERVATION_STATUSES.NO_SHOW, "Não comparecimento", "danger"],
    ])("labels %s", (status, label, tone) => {
        const reservation = { status, holdExpiresAt: null };

        expect(getReservationStatusLabel(reservation, NOW)).toBe(label);
        expect(getReservationStatusTone(reservation, NOW)).toBe(tone);
    });

    it("labels a pending payment by its hold", () => {
        const active = {
            status: RESERVATION_STATUSES.PENDING_PAYMENT,
            holdExpiresAt: "2026-12-06T15:10:00.000Z",
        };
        const expired = {
            ...active,
            holdExpiresAt: "2026-12-06T14:00:00.000Z",
        };

        expect(getReservationStatusLabel(active, NOW)).toBe(
            "Aguardando pagamento",
        );
        expect(getReservationStatusLabel(expired, NOW)).toBe(
            EXPIRED_HOLD_LABEL,
        );
        expect(isReservationActive(active, NOW)).toBe(true);
        expect(isReservationActive(expired, NOW)).toBe(false);
    });
});

describe("unknown and room statuses", () => {
    it("falls back to the raw status with a neutral tone", () => {
        const reservation = { status: "ARCHIVED", holdExpiresAt: null };

        expect(getReservationStatusLabel(reservation, NOW)).toBe("ARCHIVED");
        expect(getReservationStatusTone(reservation, NOW)).toBe("neutral");
        expect(getReservationRoomStatusLabel("ARCHIVED")).toBe("ARCHIVED");
    });

    it("gives an expired hold a neutral tone", () => {
        const expired = {
            status: RESERVATION_STATUSES.PENDING_PAYMENT,
            holdExpiresAt: "2026-12-06T14:00:00.000Z",
        };

        expect(getReservationStatusTone(expired, NOW)).toBe("neutral");
    });

    it.each([
        ["PENDING_PAYMENT", "Aguardando pagamento"],
        ["CONFIRMED", "Confirmado"],
        ["CANCELLED", "Cancelado"],
        ["COMPLETED", "Concluído"],
        ["NO_SHOW", "Não comparecimento"],
    ])("labels the room status %s", (status, label) => {
        expect(getReservationRoomStatusLabel(status)).toBe(label);
    });
});

describe("reservation formatting", () => {
    it("formats amounts in BRL with thousands and cents", () => {
        expect(formatPrice("440.00")).toBe("R$ 440,00");
        expect(formatPrice("12345.67")).toBe("R$ 12.345,67");
    });

    it("formats the room count and a date-time in São Paulo", () => {
        expect(formatRoomCount(1)).toBe("1 quarto");
        expect(formatRoomCount(3)).toBe("3 quartos");
        expect(formatDateTime("2026-12-09T17:00:00.000Z")).toBe(
            "09/12/2026, 14:00",
        );
    });

    it("describes the refund deadline before and after it passes", () => {
        const refundDeadline = "2026-12-09T17:00:00.000Z";

        expect(
            describeCancellationPolicy({ refundDeadline, isRefundable: true }),
        ).toContain("reembolso integral até 09/12/2026, 14:00");
        expect(
            describeCancellationPolicy({ refundDeadline, isRefundable: false }),
        ).toContain("terminou em 09/12/2026, 14:00");
    });
});

describe("reservation list query and links", () => {
    it("defaults to the upcoming tab and the first page", () => {
        expect(parseReservationListQuery({})).toEqual({
            tab: RESERVATION_TABS.UPCOMING,
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("keeps a valid tab and page and drops invalid ones", () => {
        expect(
            parseReservationListQuery({ tab: "past", page: "3" }),
        ).toMatchObject({ tab: RESERVATION_TABS.PAST, page: 3 });
        expect(
            parseReservationListQuery({ tab: "all", page: "-1" }),
        ).toMatchObject({ tab: RESERVATION_TABS.UPCOMING, page: 1 });
    });

    it("builds the list and detail links", () => {
        expect(buildReservationsHref({ tab: "past" })).toBe(
            "/reservations?tab=past",
        );
        expect(buildReservationsHref({ tab: "cancelled", page: 2 })).toBe(
            "/reservations?tab=cancelled&page=2",
        );
        expect(buildReservationHref("reservation-1")).toBe(
            "/reservations/reservation-1",
        );
    });
});

describe("RESERVATION_STATUS_OPTIONS", () => {
    it("lists every reservation status with its label", () => {
        expect(RESERVATION_STATUS_OPTIONS.map(({ value }) => value)).toEqual(
            Object.values(RESERVATION_STATUSES),
        );
        expect(RESERVATION_STATUS_OPTIONS).toContainEqual({
            value: RESERVATION_STATUSES.PARTIALLY_CANCELLED,
            label: "Parcialmente cancelada",
        });
    });
});
