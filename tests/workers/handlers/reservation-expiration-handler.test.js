import { describe, expect, it, vi } from "vitest";
import { createReservationExpirationHandler } from "../../../src/workers/handlers/reservation-expiration-handler.js";

function buildHandler() {
    const reservationExpirationService = {
        expireOverdueReservations: vi.fn(async () => ({ expiredCount: 1 })),
    };
    return {
        reservationExpirationService,
        handler: createReservationExpirationHandler({
            reservationExpirationService,
        }),
    };
}

describe("createReservationExpirationHandler", () => {
    it("expires the overdue reservations", async () => {
        const { handler, reservationExpirationService } = buildHandler();

        await handler.handle({});

        expect(handler.type).toBe("reservation.expiration");
        expect(
            reservationExpirationService.expireOverdueReservations,
        ).toHaveBeenCalledTimes(1);
    });

    it("lets a failure reach the worker so the job is retried", async () => {
        const { handler, reservationExpirationService } = buildHandler();
        reservationExpirationService.expireOverdueReservations.mockRejectedValue(
            new Error("MySQL down"),
        );

        await expect(handler.handle({})).rejects.toThrow("MySQL down");
    });

    it("accepts only an empty payload", () => {
        const { handler } = buildHandler();

        expect(handler.payloadSchema.safeParse({}).success).toBe(true);
        expect(handler.payloadSchema.safeParse({ id: "x" }).success).toBe(
            false,
        );
    });
});
