import { describe, expect, it } from "vitest";
import { RESERVATION_ROOM_STATUSES } from "../../src/constants/reservation-statuses.js";
import { ROOM_STATUSES } from "../../src/constants/room-statuses.js";
import { buildUnavailableRoomWhere } from "../../src/repositories/availability-repository.js";

const NOW = new Date("2027-03-01T12:00:00.000Z");
const STAY = Object.freeze({
    checkIn: new Date("2027-03-10T00:00:00.000Z"),
    checkOut: new Date("2027-03-12T00:00:00.000Z"),
});
const RESERVATION_ID = "33333333-3333-4333-8333-333333333333";

const BLOCK_OVERLAP = {
    startAt: { lt: STAY.checkOut },
    endAt: { gt: STAY.checkIn },
};

describe("buildUnavailableRoomWhere", () => {
    it("lists every reason that takes a room out of the stay", () => {
        expect(buildUnavailableRoomWhere(STAY, { now: NOW })).toEqual({
            OR: [
                { isActive: false },
                { status: { not: ROOM_STATUSES.AVAILABLE } },
                { roomType: { isActive: false } },
                { blocks: { some: BLOCK_OVERLAP } },
                { unit: { blocks: { some: BLOCK_OVERLAP } } },
                {
                    reservations: {
                        some: {
                            reservation: {
                                checkIn: { lt: STAY.checkOut },
                                checkOut: { gt: STAY.checkIn },
                            },
                            OR: [
                                {
                                    status: RESERVATION_ROOM_STATUSES.CONFIRMED,
                                },
                                {
                                    status: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
                                    reservation: {
                                        holdExpiresAt: { gt: NOW },
                                    },
                                },
                            ],
                        },
                    },
                },
            ],
        });
    });

    it("ignores the caller's own reservation when revalidating", () => {
        const where = buildUnavailableRoomWhere(STAY, {
            now: NOW,
            excludeReservationId: RESERVATION_ID,
        });

        expect(where.OR.at(-1).reservations.some.reservationId).toEqual({
            not: RESERVATION_ID,
        });
    });
});
