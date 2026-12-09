import { describe, expect, it, vi } from "vitest";
import { createReservationRepository } from "../../src/repositories/reservation-repository.js";

describe("reservationRepository.listForCheckInReminder", () => {
    it("reads only confirmed stays starting inside the civil date range", async () => {
        const prisma = { reservation: { findMany: vi.fn(async () => []) } };
        const repository = createReservationRepository(() => prisma);
        const from = new Date("2026-12-09T00:00:00.000Z");
        const to = new Date("2026-12-11T00:00:00.000Z");

        await repository.listForCheckInReminder({ from, to });

        const [query] = prisma.reservation.findMany.mock.calls[0];
        expect(query.where).toEqual({
            status: { in: ["CONFIRMED", "PARTIALLY_CANCELLED"] },
            checkIn: { gte: from, lte: to },
            rooms: { some: { status: "CONFIRMED" } },
        });
        expect(query.select.rooms.where).toEqual({ status: "CONFIRMED" });
        expect(query.select.rooms.take).toBe(1);
    });
});
