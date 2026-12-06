import { describe, expect, it, vi } from "vitest";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { SYSTEM_SETTING_KEYS } from "../../src/constants/system-settings.js";
import { createOverbookingService } from "../../src/services/overbooking-service.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const RESERVATION_ID = "55555555-5555-4555-8555-555555555555";
const NOW = "2026-12-02T15:00:00.000Z";
const CLIENT = { transaction: true };
const RANGE = {
    checkIn: new Date("2026-12-10T00:00:00.000Z"),
    checkOut: new Date("2026-12-11T00:00:00.000Z"),
};

function buildUnit({ rooms = 10, percent = 0 } = {}) {
    return {
        id: UNIT_ID,
        overbookingPercentage: percent,
        blocks: [],
        rooms: Array.from({ length: rooms }, (_, index) => ({
            id: `room-${index}`,
            blocks: [],
        })),
    };
}

function buildStays(count) {
    return Array.from({ length: count }, () => ({ ...RANGE }));
}

function createService({
    unit = buildUnit(),
    occupied = 0,
    maxSetting = null,
    isLocked = true,
} = {}) {
    const overbookingRepository = {
        lockUnit: vi.fn().mockResolvedValue(isLocked),
        findUnitCapacity: vi.fn().mockResolvedValue(unit),
        findOccupyingStays: vi.fn().mockResolvedValue(buildStays(occupied)),
    };
    const systemSettingRepository = {
        findByKey: vi
            .fn()
            .mockResolvedValue(
                maxSetting === null ? null : { value: maxSetting },
            ),
    };
    const service = createOverbookingService({
        overbookingRepository,
        systemSettingRepository,
        clock: createFakeClock(NOW).now,
    });
    return { service, overbookingRepository, systemSettingRepository };
}

function assertLimit(service, roomIds = ["room-new"]) {
    return service.assertWithinCommercialLimit(
        { unitId: UNIT_ID, range: RANGE, roomIds },
        CLIENT,
    );
}

describe("OverbookingService.assertWithinCommercialLimit", () => {
    it("sells up to the physical capacity with 0% and reports the night that reached it", async () => {
        const { service } = createService({ occupied: 9 });

        await expect(assertLimit(service)).resolves.toEqual({
            limitReachedNights: ["2026-12-10"],
        });
    });

    it("refuses with 409 OVERBOOKING_LIMIT_REACHED one room over 0% (RN050, RF070)", async () => {
        const { service } = createService({ occupied: 10 });

        await expect(assertLimit(service)).rejects.toMatchObject({
            code: ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
            name: "ConflictError",
        });
    });

    it("sells 10% over the physical capacity and refuses the next room (RN047, RN048)", async () => {
        const reaching = createService({
            unit: buildUnit({ percent: 10 }),
            occupied: 10,
        });
        const over = createService({
            unit: buildUnit({ percent: 10 }),
            occupied: 11,
        });

        await expect(assertLimit(reaching.service)).resolves.toEqual({
            limitReachedNights: ["2026-12-10"],
        });
        await expect(assertLimit(over.service)).rejects.toMatchObject({
            code: ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
        });
    });

    it("does not report the limit while capacity is left", async () => {
        const { service } = createService({ occupied: 3 });

        await expect(assertLimit(service)).resolves.toEqual({
            limitReachedNights: [],
        });
    });

    it("caps the unit percentage with MAX_OVERBOOKING_PERCENT (RN127)", async () => {
        const { service, systemSettingRepository } = createService({
            unit: buildUnit({ percent: 10 }),
            occupied: 10,
            maxSetting: "0",
        });

        await expect(assertLimit(service)).rejects.toMatchObject({
            code: ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
        });
        expect(systemSettingRepository.findByKey).toHaveBeenCalledWith(
            SYSTEM_SETTING_KEYS.MAX_OVERBOOKING_PERCENT,
            CLIENT,
        );
    });

    it("counts each requested room once", async () => {
        const { service } = createService({ occupied: 9 });

        await expect(
            assertLimit(service, ["room-new", "room-new"]),
        ).resolves.toEqual({ limitReachedNights: ["2026-12-10"] });
    });

    it("reads occupying stays excluding the reservation being changed", async () => {
        const { service, overbookingRepository } = createService();

        await service.assertWithinCommercialLimit(
            {
                unitId: UNIT_ID,
                range: RANGE,
                roomIds: ["room-new"],
                excludeReservationId: RESERVATION_ID,
            },
            CLIENT,
        );

        expect(overbookingRepository.findOccupyingStays).toHaveBeenCalledWith(
            UNIT_ID,
            RANGE,
            { now: new Date(NOW), excludeReservationId: RESERVATION_ID },
            CLIENT,
        );
    });

    it("answers 404 UNIT_NOT_FOUND for a missing unit", async () => {
        const { service } = createService({ unit: null });

        await expect(assertLimit(service)).rejects.toMatchObject({
            code: ERROR_CODES.UNIT_NOT_FOUND,
        });
    });
});

describe("OverbookingService.lockUnit", () => {
    it("locks the unit row in the transaction", async () => {
        const { service, overbookingRepository } = createService();

        await service.lockUnit(UNIT_ID, CLIENT);

        expect(overbookingRepository.lockUnit).toHaveBeenCalledWith(
            UNIT_ID,
            CLIENT,
        );
    });

    it("answers 404 UNIT_NOT_FOUND when the unit row does not exist", async () => {
        const { service } = createService({ isLocked: false });

        await expect(service.lockUnit(UNIT_ID, CLIENT)).rejects.toMatchObject({
            code: ERROR_CODES.UNIT_NOT_FOUND,
        });
    });
});
