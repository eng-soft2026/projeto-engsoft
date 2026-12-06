import { randomUUID } from "node:crypto";
import { buildGuest } from "./guest-factory.js";

export function buildReservationInput({
    roomIds = [randomUUID()],
    ...overrides
} = {}) {
    return {
        holdId: randomUUID(),
        guests: roomIds.map((roomId) => buildGuest({ roomId })),
        ...overrides,
    };
}

export function buildCancelReservationRoomInput(overrides = {}) {
    return {
        reservationRoomId: randomUUID(),
        reason: "Mudança de planos",
        ...overrides,
    };
}
