import { describe, expect, it, vi } from "vitest";
import { createReservationExpirationService } from "../../src/services/reservation-expiration-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const NOW = "2026-12-09T12:00:00.000Z";
const CLIENT = Object.freeze({ name: "transaction" });

function buildReservation(id, overrides = {}) {
    return {
        id,
        status: "PENDING_PAYMENT",
        holdExpiresAt: new Date("2026-12-09T11:59:00.000Z"),
        rooms: [{ status: "PENDING_PAYMENT", room: { unitId: `unit-${id}` } }],
        ...overrides,
    };
}

function buildContext(reservations, overrides = {}) {
    const byId = new Map(reservations.map((item) => [item.id, item]));
    const reservationRepository = {
        listOverdueIds: vi.fn(async (_now, limit) =>
            [...byId.keys()].slice(0, limit),
        ),
        lockForUpdate: vi.fn(async () => {}),
        findForExpiration: vi.fn(async (id) => byId.get(id) ?? null),
        updateStatusIfCurrent: vi.fn(async () => true),
        cancelPendingRooms: vi.fn(async () => 1),
    };
    const availabilityCache = { invalidateUnits: vi.fn(async () => {}) };
    const paymentService = { cancelOpenPayments: vi.fn(async () => {}) };
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const service = createReservationExpirationService({
        reservationRepository,
        availabilityCache,
        paymentService,
        transactionRunner: { run: (work) => work(CLIENT) },
        clock: createFakeClock(NOW).now,
        logger,
        ...overrides,
    });
    return {
        service,
        reservationRepository,
        availabilityCache,
        paymentService,
        logger,
    };
}

describe("createReservationExpirationService", () => {
    it("cancels the overdue reservation and its pending rooms", async () => {
        const context = buildContext([buildReservation("a")]);

        await expect(
            context.service.expireOverdueReservations(),
        ).resolves.toEqual({ expiredCount: 1 });

        const { reservationRepository, availabilityCache } = context;
        expect(reservationRepository.listOverdueIds).toHaveBeenCalledWith(
            new Date(NOW),
            100,
        );
        expect(reservationRepository.lockForUpdate).toHaveBeenCalledWith(
            "a",
            CLIENT,
        );
        expect(
            reservationRepository.lockForUpdate.mock.invocationCallOrder[0],
        ).toBeLessThan(
            reservationRepository.findForExpiration.mock.invocationCallOrder[0],
        );
        expect(
            reservationRepository.updateStatusIfCurrent,
        ).toHaveBeenCalledWith("a", "PENDING_PAYMENT", "CANCELLED", CLIENT);
        expect(reservationRepository.cancelPendingRooms).toHaveBeenCalledWith(
            {
                reservationId: "a",
                cancelledAt: new Date(NOW),
                reason: "Prazo de pagamento expirado.",
            },
            CLIENT,
        );
        expect(availabilityCache.invalidateUnits).toHaveBeenCalledWith([
            "unit-a",
        ]);
    });

    it.each([
        ["paid meanwhile", { status: "CONFIRMED" }],
        [
            "given a new deadline meanwhile",
            { holdExpiresAt: new Date("2026-12-09T12:15:00.000Z") },
        ],
        ["already expired by another worker", { status: "CANCELLED" }],
    ])("does not touch a reservation %s", async (_label, overrides) => {
        const context = buildContext([buildReservation("a", overrides)]);

        await expect(
            context.service.expireOverdueReservations(),
        ).resolves.toEqual({ expiredCount: 0 });

        expect(
            context.reservationRepository.updateStatusIfCurrent,
        ).not.toHaveBeenCalled();
        expect(
            context.reservationRepository.cancelPendingRooms,
        ).not.toHaveBeenCalled();
        expect(
            context.availabilityCache.invalidateUnits,
        ).not.toHaveBeenCalled();
    });

    it("ignores a reservation that no longer exists", async () => {
        const context = buildContext([buildReservation("a")]);
        context.reservationRepository.findForExpiration.mockResolvedValue(null);

        await expect(
            context.service.expireOverdueReservations(),
        ).resolves.toEqual({ expiredCount: 0 });
    });

    it("leaves the rooms alone when the conditional update loses the race", async () => {
        const context = buildContext([buildReservation("a")]);
        context.reservationRepository.updateStatusIfCurrent.mockResolvedValue(
            false,
        );

        await expect(
            context.service.expireOverdueReservations(),
        ).resolves.toEqual({ expiredCount: 0 });

        expect(
            context.reservationRepository.cancelPendingRooms,
        ).not.toHaveBeenCalled();
        expect(
            context.availabilityCache.invalidateUnits,
        ).not.toHaveBeenCalled();
    });

    it("expires the others when one fails and fails the job", async () => {
        const context = buildContext([
            buildReservation("a"),
            buildReservation("b"),
        ]);
        context.reservationRepository.lockForUpdate.mockRejectedValueOnce(
            new Error("deadlock"),
        );

        await expect(
            context.service.expireOverdueReservations(),
        ).rejects.toThrow("1 of 2 reservations could not be expired");

        expect(context.availabilityCache.invalidateUnits.mock.calls).toEqual([
            [["unit-b"]],
        ]);
        expect(context.logger.error).toHaveBeenCalledWith(
            "Reservation expiration failed",
            expect.objectContaining({ reservationId: "a" }),
        );
    });

    it("cancels the open payments only of the expired reservations", async () => {
        const context = buildContext([
            buildReservation("a"),
            buildReservation("b", { status: "CONFIRMED" }),
            buildReservation("c"),
        ]);
        context.paymentService.cancelOpenPayments.mockRejectedValueOnce(
            new Error("MySQL down"),
        );

        await expect(
            context.service.expireOverdueReservations(),
        ).resolves.toEqual({ expiredCount: 2 });

        expect(context.paymentService.cancelOpenPayments.mock.calls).toEqual([
            ["a"],
            ["c"],
        ]);
        expect(context.logger.warn).toHaveBeenCalledWith(
            "Payments of an expired reservation kept open",
            expect.objectContaining({ reservationId: "a" }),
        );
    });

    it("limits the batch", async () => {
        const context = buildContext(
            [buildReservation("a"), buildReservation("b")],
            { batchSize: 1 },
        );

        await expect(
            context.service.expireOverdueReservations(),
        ).resolves.toEqual({ expiredCount: 1 });
    });

    it.each([
        ["some reservation is overdue", [buildReservation("a")], true],
        ["none is overdue", [], false],
    ])("tells whether %s", async (_label, reservations, expected) => {
        const context = buildContext(reservations);

        await expect(context.service.hasOverdueReservations()).resolves.toBe(
            expected,
        );

        expect(
            context.reservationRepository.listOverdueIds,
        ).toHaveBeenCalledWith(new Date(NOW), 1);
    });
});
