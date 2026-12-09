import { describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { buildNightKeys } from "../../src/modules/reservations/hold-store.js";
import { createReservationHoldService } from "../../src/services/reservation-hold-service.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const OTHER_UNIT_ID = "4a2d3b5f-9c8e-4d7b-8f32-6e1c8b2d0a44";
const ROOM_A = "11111111-1111-4111-8111-111111111111";
const ROOM_B = "22222222-2222-4222-8222-222222222222";
const HOLD_ID = "33333333-3333-4333-8333-333333333333";
const OTHER_HOLD_ID = "44444444-4444-4444-8444-444444444444";
const NOW = "2026-12-02T15:00:00.000Z";
const CUSTOMER = { id: "customer-1", role: "CUSTOMER" };
const OTHER_CUSTOMER = { id: "customer-2", role: "CUSTOMER" };

const STAY = {
    roomIds: [ROOM_B, ROOM_A],
    checkIn: "2026-12-10",
    checkOut: "2026-12-12",
};

function createMemoryHoldStore(clock) {
    const entries = new Map();

    function readLive(key) {
        const entry = entries.get(key);
        if (!entry || entry.expiresAt <= clock.now().getTime()) {
            entries.delete(key);
            return null;
        }
        return entry.value;
    }

    return {
        entries,
        acquire: vi.fn(async (hold, ttlSeconds) => {
            const nightKeys = buildNightKeys(hold);
            if (nightKeys.some((key) => readLive(key) !== null)) {
                return false;
            }
            const expiresAt = clock.now().getTime() + ttlSeconds * 1000;
            for (const key of nightKeys) {
                entries.set(key, { value: hold.id, expiresAt });
            }
            entries.set(`hold:${hold.id}`, { value: hold, expiresAt });
            return true;
        }),
        find: vi.fn(async (holdId) => readLive(`hold:${holdId}`)),
        release: vi.fn(async (hold) => {
            for (const key of buildNightKeys(hold)) {
                if (readLive(key) === hold.id) {
                    entries.delete(key);
                }
            }
            entries.delete(`hold:${hold.id}`);
        }),
    };
}

function createRepository(overrides = {}) {
    return {
        findPublicRooms: vi.fn(async (roomIds) =>
            roomIds.map((id) => ({ id, unitId: UNIT_ID })),
        ),
        findUnavailableRoomIds: vi.fn().mockResolvedValue([]),
        ...overrides,
    };
}

function createService({ repository = createRepository(), ...deps } = {}) {
    const clock = createFakeClock(NOW);
    const holdStore = deps.holdStore ?? createMemoryHoldStore(clock);
    const ids = [HOLD_ID, OTHER_HOLD_ID];
    const availabilityService = { assertBookableDates: vi.fn() };
    const logger = { error: vi.fn() };
    const service = createReservationHoldService({
        holdStore,
        availabilityService,
        availabilityRepository: repository,
        clock: clock.now,
        generateId: () => ids.shift(),
        logger,
        ...deps,
    });
    return {
        service,
        holdStore,
        repository,
        availabilityService,
        clock,
        logger,
    };
}

describe("ReservationHoldService.createHold", () => {
    it("holds every room for 15 minutes and returns the hold", async () => {
        const { service, availabilityService, repository } = createService();

        const hold = await service.createHold(CUSTOMER, STAY);

        expect(hold).toEqual({
            holdId: HOLD_ID,
            unitId: UNIT_ID,
            roomIds: [ROOM_A, ROOM_B],
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            expiresAt: "2026-12-02T15:15:00.000Z",
        });
        expect(availabilityService.assertBookableDates).toHaveBeenCalledWith({
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
        });
        expect(repository.findUnavailableRoomIds).toHaveBeenCalledWith(
            { roomIds: [ROOM_A, ROOM_B] },
            {
                checkIn: new Date("2026-12-10T00:00:00.000Z"),
                checkOut: new Date("2026-12-12T00:00:00.000Z"),
            },
            { now: new Date(NOW) },
        );
    });

    it("counts only the holds actually created", async () => {
        const metrics = { recordHolds: vi.fn() };
        const { service } = createService({ metrics });

        await service.createHold(CUSTOMER, STAY);
        await expect(
            service.createHold(OTHER_CUSTOMER, STAY),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });

        expect(metrics.recordHolds).toHaveBeenCalledOnce();
        expect(metrics.recordHolds).toHaveBeenCalledWith("created");
    });

    it("lets only one of two customers hold the same room", async () => {
        const { service } = createService();

        await service.createHold(CUSTOMER, STAY);

        await expect(
            service.createHold(OTHER_CUSTOMER, {
                roomIds: [ROOM_A],
                checkIn: "2026-12-11",
                checkOut: "2026-12-14",
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
    });

    it("holds nothing when one room of the request is already held", async () => {
        const { service, holdStore } = createService();
        await service.createHold(CUSTOMER, { ...STAY, roomIds: [ROOM_B] });

        await expect(
            service.createHold(OTHER_CUSTOMER, STAY),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });

        const heldValues = [...holdStore.entries.values()].map(
            (entry) => entry.value,
        );
        expect(heldValues).not.toContain(OTHER_HOLD_ID);
    });

    it("allows back-to-back stays on the same room", async () => {
        const { service } = createService();
        await service.createHold(CUSTOMER, STAY);

        const hold = await service.createHold(OTHER_CUSTOMER, {
            roomIds: [ROOM_A],
            checkIn: "2026-12-12",
            checkOut: "2026-12-13",
        });

        expect(hold.holdId).toBe(OTHER_HOLD_ID);
    });

    it("frees the room once the hold expires", async () => {
        const { service, clock } = createService();
        await service.createHold(CUSTOMER, STAY);

        clock.advance({ minutes: 15 });

        await expect(
            service.createHold(OTHER_CUSTOMER, STAY),
        ).resolves.toMatchObject({ holdId: OTHER_HOLD_ID });
    });

    it("refuses rooms the database reports as unavailable", async () => {
        const repository = createRepository({
            findUnavailableRoomIds: vi.fn().mockResolvedValue([ROOM_A]),
        });
        const { service, holdStore } = createService({ repository });

        await expect(service.createHold(CUSTOMER, STAY)).rejects.toMatchObject({
            code: ERROR_CODES.ROOM_NOT_AVAILABLE,
        });
        expect(holdStore.acquire).not.toHaveBeenCalled();
    });

    it("refuses a room outside the public catalog", async () => {
        const repository = createRepository({
            findPublicRooms: vi
                .fn()
                .mockResolvedValue([{ id: ROOM_A, unitId: UNIT_ID }]),
        });
        const { service } = createService({ repository });

        await expect(service.createHold(CUSTOMER, STAY)).rejects.toMatchObject({
            code: ERROR_CODES.ROOM_NOT_FOUND,
        });
    });

    it("refuses rooms of different units", async () => {
        const repository = createRepository({
            findPublicRooms: vi.fn().mockResolvedValue([
                { id: ROOM_A, unitId: UNIT_ID },
                { id: ROOM_B, unitId: OTHER_UNIT_ID },
            ]),
        });
        const { service } = createService({ repository });

        await expect(service.createHold(CUSTOMER, STAY)).rejects.toMatchObject({
            code: ERROR_CODES.VALIDATION_ERROR,
        });
    });

    it("stops on an invalid period before reading the database", async () => {
        const repository = createRepository();
        const availabilityService = {
            assertBookableDates: vi.fn(() => {
                throw Object.assign(new Error("invalid"), {
                    code: ERROR_CODES.INVALID_BOOKING_PERIOD,
                });
            }),
        };
        const { service } = createService({
            repository,
            availabilityService,
        });

        await expect(service.createHold(CUSTOMER, STAY)).rejects.toMatchObject({
            code: ERROR_CODES.INVALID_BOOKING_PERIOD,
        });
        expect(repository.findPublicRooms).not.toHaveBeenCalled();
    });

    it("answers 503 when the hold store fails", async () => {
        const holdStore = {
            acquire: vi.fn().mockRejectedValue(new Error("connection lost")),
        };
        const { service, logger } = createService({ holdStore });

        await expect(service.createHold(CUSTOMER, STAY)).rejects.toMatchObject({
            code: ERROR_CODES.SERVICE_UNAVAILABLE,
        });
        expect(logger.error).toHaveBeenCalledOnce();
    });
});

describe("ReservationHoldService.getActiveHold", () => {
    it("keeps the original deadline: reading never extends the hold", async () => {
        const { service, clock } = createService();
        await service.createHold(CUSTOMER, STAY);

        clock.advance({ minutes: 10 });
        const hold = await service.getActiveHold(CUSTOMER, HOLD_ID);

        expect(hold.expiresAt).toBe("2026-12-02T15:15:00.000Z");
        clock.advance({ minutes: 5 });
        await expect(
            service.getActiveHold(CUSTOMER, HOLD_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOLD_EXPIRED });
    });

    it("treats a hold of another customer as expired", async () => {
        const { service } = createService();
        await service.createHold(CUSTOMER, STAY);

        await expect(
            service.getActiveHold(OTHER_CUSTOMER, HOLD_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOLD_EXPIRED });
    });
});

describe("ReservationHoldService.releaseHold", () => {
    it("releases the rooms so another customer can hold them", async () => {
        const { service } = createService();
        await service.createHold(CUSTOMER, STAY);

        await expect(service.releaseHold(CUSTOMER, HOLD_ID)).resolves.toEqual({
            holdId: HOLD_ID,
        });

        await expect(
            service.createHold(OTHER_CUSTOMER, STAY),
        ).resolves.toMatchObject({ holdId: OTHER_HOLD_ID });
    });

    it("answers 404 for a hold of another customer and keeps it", async () => {
        const { service, holdStore } = createService();
        await service.createHold(CUSTOMER, STAY);

        await expect(
            service.releaseHold(OTHER_CUSTOMER, HOLD_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOLD_NOT_FOUND });
        expect(holdStore.release).not.toHaveBeenCalled();
    });

    it("answers 404 for an expired hold", async () => {
        const { service, clock } = createService();
        await service.createHold(CUSTOMER, STAY);
        clock.advance({ minutes: 15 });

        await expect(
            service.releaseHold(CUSTOMER, HOLD_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOLD_NOT_FOUND });
    });
});
