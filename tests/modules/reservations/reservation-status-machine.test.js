import { describe, expect, it } from "vitest";
import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../../../src/constants/reservation-statuses.js";
import { ConflictError, ERROR_CODES } from "../../../src/lib/errors.js";
import {
    assertReservationRoomTransition,
    assertReservationTransition,
    canTransitionReservation,
    canTransitionReservationRoom,
    isFinalReservationStatus,
} from "../../../src/modules/reservations/reservation-status-machine.js";

const {
    PENDING_PAYMENT,
    CONFIRMED,
    PARTIALLY_CANCELLED,
    CANCELLED,
    COMPLETED,
    NO_SHOW,
} = RESERVATION_STATUSES;

const ALLOWED_RESERVATION_TRANSITIONS = [
    [PENDING_PAYMENT, CONFIRMED],
    [PENDING_PAYMENT, PARTIALLY_CANCELLED],
    [PENDING_PAYMENT, CANCELLED],
    [CONFIRMED, PENDING_PAYMENT],
    [CONFIRMED, PARTIALLY_CANCELLED],
    [CONFIRMED, CANCELLED],
    [CONFIRMED, COMPLETED],
    [CONFIRMED, NO_SHOW],
    [PARTIALLY_CANCELLED, PENDING_PAYMENT],
    [PARTIALLY_CANCELLED, CANCELLED],
    [PARTIALLY_CANCELLED, COMPLETED],
    [PARTIALLY_CANCELLED, NO_SHOW],
];

const ALLOWED_ROOM_TRANSITIONS = [
    [
        RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
        RESERVATION_ROOM_STATUSES.CONFIRMED,
    ],
    [
        RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
        RESERVATION_ROOM_STATUSES.CANCELLED,
    ],
    [RESERVATION_ROOM_STATUSES.CONFIRMED, RESERVATION_ROOM_STATUSES.CANCELLED],
    [RESERVATION_ROOM_STATUSES.CONFIRMED, RESERVATION_ROOM_STATUSES.COMPLETED],
    [RESERVATION_ROOM_STATUSES.CONFIRMED, RESERVATION_ROOM_STATUSES.NO_SHOW],
];

function listForbidden(statuses, allowed) {
    return statuses.flatMap((from) =>
        statuses
            .filter(
                (to) =>
                    !allowed.some(
                        ([allowedFrom, allowedTo]) =>
                            allowedFrom === from && allowedTo === to,
                    ),
            )
            .map((to) => [from, to]),
    );
}

const FORBIDDEN_RESERVATION_TRANSITIONS = listForbidden(
    Object.values(RESERVATION_STATUSES),
    ALLOWED_RESERVATION_TRANSITIONS,
);

const FORBIDDEN_ROOM_TRANSITIONS = listForbidden(
    Object.values(RESERVATION_ROOM_STATUSES),
    ALLOWED_ROOM_TRANSITIONS,
);

function captureError(run) {
    try {
        run();
    } catch (error) {
        return error;
    }
    return null;
}

describe("reservation status machine", () => {
    it.each(ALLOWED_RESERVATION_TRANSITIONS)(
        "allows the reservation transition %s -> %s",
        (from, to) => {
            expect(canTransitionReservation(from, to)).toBe(true);
            expect(() => assertReservationTransition(from, to)).not.toThrow();
        },
    );

    it.each(FORBIDDEN_RESERVATION_TRANSITIONS)(
        "refuses the reservation transition %s -> %s with 409",
        (from, to) => {
            const error = captureError(() =>
                assertReservationTransition(from, to),
            );

            expect(canTransitionReservation(from, to)).toBe(false);
            expect(error).toBeInstanceOf(ConflictError);
            expect(error.code).toBe(ERROR_CODES.INVALID_RESERVATION_STATUS);
            expect(error.statusCode).toBe(409);
        },
    );

    it.each(ALLOWED_ROOM_TRANSITIONS)(
        "allows the room transition %s -> %s",
        (from, to) => {
            expect(canTransitionReservationRoom(from, to)).toBe(true);
            expect(() =>
                assertReservationRoomTransition(from, to),
            ).not.toThrow();
        },
    );

    it.each(FORBIDDEN_ROOM_TRANSITIONS)(
        "refuses the room transition %s -> %s with 409",
        (from, to) => {
            const error = captureError(() =>
                assertReservationRoomTransition(from, to),
            );

            expect(canTransitionReservationRoom(from, to)).toBe(false);
            expect(error.code).toBe(ERROR_CODES.INVALID_RESERVATION_STATUS);
        },
    );

    it("refuses an unknown status", () => {
        expect(canTransitionReservation("EXPIRED", CANCELLED)).toBe(false);
        expect(canTransitionReservationRoom("EXPIRED", CANCELLED)).toBe(false);
    });

    it("marks cancelled, completed and no-show as final", () => {
        expect(isFinalReservationStatus(CANCELLED)).toBe(true);
        expect(isFinalReservationStatus(COMPLETED)).toBe(true);
        expect(isFinalReservationStatus(NO_SHOW)).toBe(true);
        expect(isFinalReservationStatus(CONFIRMED)).toBe(false);
        expect(isFinalReservationStatus(PARTIALLY_CANCELLED)).toBe(false);
        expect(isFinalReservationStatus(PENDING_PAYMENT)).toBe(false);
    });
});
