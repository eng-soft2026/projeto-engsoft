import { describe, expect, it, vi } from "vitest";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import {
    BLOCK_DELETE_OUTCOMES,
    BLOCK_WARNING_CODES,
    createAvailabilityBlockService,
} from "../../src/services/availability-block-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const HOTEL_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const UNIT_ID = "b1c9f33a-8b7d-4c6a-9e21-3f1c2a4e0001";
const ROOM_ID = "c1c9f33a-8b7d-4c6a-9e21-3f1c2a4e0002";
const OTHER_ROOM_ID = "c1c9f33a-8b7d-4c6a-9e21-3f1c2a4e0003";
const BLOCK_ID = "d1c9f33a-8b7d-4c6a-9e21-3f1c2a4e0005";
const TRANSACTION_CLIENT = Object.freeze({ id: "transaction-client" });
const NOW = "2026-12-10T15:00:00.000Z";

const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const ADDITIONAL_MANAGER = Object.freeze({ id: "manager-3", role: "MANAGER" });
const OTHER_MANAGER = Object.freeze({ id: "manager-2", role: "MANAGER" });
const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });

const INPUT = Object.freeze({
    startDate: "2026-12-20",
    endDate: "2026-12-23",
    reason: "Manutenção do ar-condicionado",
});

const CALENDAR_ROOMS = Object.freeze([
    {
        id: ROOM_ID,
        number: "101",
        floor: 1,
        status: "AVAILABLE",
        roomType: { name: "Standard", isActive: true },
    },
    {
        id: OTHER_ROOM_ID,
        number: "102",
        floor: 1,
        status: "MAINTENANCE",
        roomType: { name: "Luxo", isActive: false },
    },
]);

function toDate(value) {
    return new Date(`${value}T00:00:00.000Z`);
}

function buildBlock(overrides = {}) {
    return {
        id: BLOCK_ID,
        startAt: toDate("2026-12-20"),
        endAt: toDate("2026-12-23"),
        reason: INPUT.reason,
        createdByUserId: MANAGER.id,
        createdAt: new Date(NOW),
        ...overrides,
    };
}

function createBlockAccess({ existing, overlapping, ownerField, withAccess }) {
    return {
        create: vi.fn(async (data) =>
            buildBlock({
                [ownerField]: data[ownerField],
                startAt: data.startAt,
                endAt: data.endAt,
                reason: data.reason,
                createdByUserId: data.createdByUserId,
            }),
        ),
        list: vi.fn(async () => (existing ? [existing] : [])),
        count: vi.fn(async () => (existing ? 1 : 0)),
        findByIdWithAccess: vi.fn(async (id) =>
            existing?.id === id ? withAccess(existing) : null,
        ),
        findOverlapping: vi.fn(async () => overlapping),
        listOverlapping: vi.fn(async () => (existing ? [existing] : [])),
        updateEnd: vi.fn(async (id, endAt) => ({ ...existing, endAt })),
        deleteById: vi.fn(async () => {}),
    };
}

function createWorld({
    hotelStatus = HOTEL_STATUSES.PUBLISHED,
    roomIsActive = true,
    unitBlock = null,
    roomBlock = null,
    overlapping = null,
    conflictingReservations = 0,
    futureReservations = 0,
} = {}) {
    const clock = createFakeClock(NOW);
    const hotel = {
        ownerUserId: MANAGER.id,
        status: hotelStatus,
        managers: [{ userId: ADDITIONAL_MANAGER.id }],
    };
    const unit = { id: UNIT_ID, hotelId: HOTEL_ID, isActive: true, hotel };

    const unitRepository = {
        findByIdWithHotel: vi.fn(async (id) => (id === UNIT_ID ? unit : null)),
    };
    const roomRepository = {
        findByIdWithAccess: vi.fn(async (id) =>
            id === ROOM_ID
                ? {
                      id,
                      unitId: UNIT_ID,
                      isActive: roomIsActive,
                      unit: { hotelId: HOTEL_ID, hotel },
                  }
                : null,
        ),
    };
    const countOccupyingReservations = vi
        .fn()
        .mockResolvedValueOnce(conflictingReservations)
        .mockResolvedValueOnce(futureReservations);
    const availabilityBlockRepository = {
        unitBlocks: createBlockAccess({
            existing: unitBlock,
            overlapping,
            ownerField: "unitId",
            withAccess: (block) => ({
                ...block,
                unit: { hotelId: HOTEL_ID, hotel },
            }),
        }),
        roomBlocks: createBlockAccess({
            existing: roomBlock,
            overlapping,
            ownerField: "roomId",
            withAccess: (block) => ({
                ...block,
                room: { unitId: UNIT_ID, unit: { hotelId: HOTEL_ID, hotel } },
            }),
        }),
        listRoomIdsByUnit: vi.fn(async () => [ROOM_ID, OTHER_ROOM_ID]),
        listCalendarRooms: vi.fn(async () => CALENDAR_ROOMS),
        listOccupyingReservationRooms: vi.fn(async () => [
            {
                id: "reservation-room-1",
                roomId: ROOM_ID,
                reservation: {
                    code: "RSV-0001",
                    checkIn: toDate("2026-12-12"),
                    checkOut: toDate("2026-12-14"),
                },
            },
        ]),
        countOccupyingReservations,
    };
    const availabilityRepository = {
        lockRooms: vi.fn(async (roomIds) => roomIds),
    };
    const hotelRepository = { lockForUpdate: vi.fn(async () => {}) };
    const transactionRunner = {
        run: vi.fn(async (work) => work(TRANSACTION_CLIENT)),
    };
    const availabilityCache = { invalidateUnits: vi.fn(async () => {}) };
    const service = createAvailabilityBlockService({
        availabilityBlockRepository,
        availabilityRepository,
        unitRepository,
        roomRepository,
        hotelRepository,
        transactionRunner,
        availabilityCache,
        clock: clock.now,
    });
    return {
        service,
        availabilityCache,
        clock,
        availabilityBlockRepository,
        availabilityRepository,
        hotelRepository,
    };
}

describe("availabilityBlockService.createRoomBlock", () => {
    it("creates the block with half-open dates inside the locked transaction", async () => {
        const world = createWorld();

        const block = await world.service.createRoomBlock(
            ADDITIONAL_MANAGER,
            ROOM_ID,
            INPUT,
        );

        expect(block).toEqual({
            id: BLOCK_ID,
            roomId: ROOM_ID,
            startDate: "2026-12-20",
            endDate: "2026-12-23",
            reason: INPUT.reason,
            createdByUserId: ADDITIONAL_MANAGER.id,
            createdAt: new Date(NOW),
            warnings: [],
        });
        expect(world.hotelRepository.lockForUpdate).toHaveBeenCalledWith(
            HOTEL_ID,
            TRANSACTION_CLIENT,
        );
        expect(world.availabilityRepository.lockRooms).toHaveBeenCalledWith(
            [ROOM_ID],
            TRANSACTION_CLIENT,
        );
        const range = {
            checkIn: toDate("2026-12-20"),
            checkOut: toDate("2026-12-23"),
        };
        expect(
            world.availabilityBlockRepository.roomBlocks.findOverlapping,
        ).toHaveBeenCalledWith(ROOM_ID, range, TRANSACTION_CLIENT);
        expect(
            world.availabilityBlockRepository.countOccupyingReservations,
        ).toHaveBeenNthCalledWith(
            1,
            { roomId: ROOM_ID },
            range,
            new Date(NOW),
            TRANSACTION_CLIENT,
        );
        expect(
            world.availabilityBlockRepository.countOccupyingReservations,
        ).toHaveBeenNthCalledWith(
            2,
            { roomId: ROOM_ID },
            { checkIn: toDate("2026-12-10"), checkOut: toDate("9999-12-31") },
            new Date(NOW),
            TRANSACTION_CLIENT,
        );
        expect(world.availabilityCache.invalidateUnits).toHaveBeenCalledWith([
            UNIT_ID,
        ]);
    });

    it("warns about future reservations outside the period (RN012)", async () => {
        const { service } = createWorld({ futureReservations: 2 });

        const block = await service.createRoomBlock(MANAGER, ROOM_ID, INPUT);

        expect(block.warnings).toEqual([
            expect.objectContaining({
                code: BLOCK_WARNING_CODES.FUTURE_RESERVATIONS,
                count: 2,
            }),
        ]);
    });

    it("refuses a block over a reservation", async () => {
        const world = createWorld({ conflictingReservations: 1 });

        await expect(
            world.service.createRoomBlock(MANAGER, ROOM_ID, INPUT),
        ).rejects.toMatchObject({
            code: ERROR_CODES.BLOCK_CONFLICTS_WITH_RESERVATION,
        });
        expect(
            world.availabilityBlockRepository.roomBlocks.create,
        ).not.toHaveBeenCalled();
    });

    it("refuses a block overlapping another block of the room", async () => {
        const { service } = createWorld({ overlapping: { id: "block-2" } });

        await expect(
            service.createRoomBlock(MANAGER, ROOM_ID, INPUT),
        ).rejects.toMatchObject({ code: ERROR_CODES.BLOCK_OVERLAP });
    });

    it("refuses a start date before today", async () => {
        const { service } = createWorld();

        await expect(
            service.createRoomBlock(MANAGER, ROOM_ID, {
                ...INPUT,
                startDate: "2026-12-09",
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_ERROR });
    });

    it("accepts a block starting today", async () => {
        const { service } = createWorld();

        await expect(
            service.createRoomBlock(MANAGER, ROOM_ID, {
                ...INPUT,
                startDate: "2026-12-10",
            }),
        ).resolves.toMatchObject({ startDate: "2026-12-10" });
    });

    it.each([HOTEL_STATUSES.UNDER_REVIEW, HOTEL_STATUSES.BLOCKED])(
        "answers 409 INVALID_HOTEL_STATUS with the hotel %s",
        async (hotelStatus) => {
            const { service } = createWorld({ hotelStatus });

            await expect(
                service.createRoomBlock(MANAGER, ROOM_ID, INPUT),
            ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_HOTEL_STATUS });
        },
    );

    it("accepts a hotel in DRAFT", async () => {
        const { service } = createWorld({ hotelStatus: HOTEL_STATUSES.DRAFT });

        await expect(
            service.createRoomBlock(MANAGER, ROOM_ID, INPUT),
        ).resolves.toMatchObject({ id: BLOCK_ID });
    });

    it("answers 409 ROOM_INACTIVE for a deactivated room", async () => {
        const { service } = createWorld({ roomIsActive: false });

        await expect(
            service.createRoomBlock(MANAGER, ROOM_ID, INPUT),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_INACTIVE });
    });

    it("answers 404 ROOM_NOT_FOUND to another manager and for an unknown room", async () => {
        const { service } = createWorld();

        await expect(
            service.createRoomBlock(OTHER_MANAGER, ROOM_ID, INPUT),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_FOUND });
        await expect(
            service.createRoomBlock(MANAGER, OTHER_ROOM_ID, INPUT),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_FOUND });
    });
});

describe("availabilityBlockService.createUnitBlock", () => {
    it("locks every room of the unit and checks reservations of the whole unit", async () => {
        const world = createWorld();

        const block = await world.service.createUnitBlock(
            MANAGER,
            UNIT_ID,
            INPUT,
        );

        expect(block).toMatchObject({ unitId: UNIT_ID, warnings: [] });
        expect(world.availabilityRepository.lockRooms).toHaveBeenCalledWith(
            [ROOM_ID, OTHER_ROOM_ID],
            TRANSACTION_CLIENT,
        );
        expect(
            world.availabilityBlockRepository.countOccupyingReservations.mock
                .calls[0][0],
        ).toEqual({ unitId: UNIT_ID });
        expect(world.availabilityCache.invalidateUnits).toHaveBeenCalledWith([
            UNIT_ID,
        ]);
    });

    it("answers 404 UNIT_NOT_FOUND to another manager", async () => {
        const { service } = createWorld();

        await expect(
            service.createUnitBlock(OTHER_MANAGER, UNIT_ID, INPUT),
        ).rejects.toMatchObject({ code: ERROR_CODES.UNIT_NOT_FOUND });
    });
});

describe("availabilityBlockService.list*Blocks", () => {
    it("lists the blocks paginated for the manager and the admin", async () => {
        const { service } = createWorld({
            roomBlock: buildBlock({ roomId: ROOM_ID }),
            unitBlock: buildBlock({ unitId: UNIT_ID }),
        });

        for (const user of [MANAGER, ADMIN]) {
            await expect(
                service.listRoomBlocks(user, ROOM_ID, {
                    page: 1,
                    pageSize: 20,
                }),
            ).resolves.toEqual({
                items: [
                    expect.objectContaining({
                        id: BLOCK_ID,
                        roomId: ROOM_ID,
                        startDate: "2026-12-20",
                        endDate: "2026-12-23",
                    }),
                ],
                page: 1,
                pageSize: 20,
                total: 1,
            });
            await expect(
                service.listUnitBlocks(user, UNIT_ID),
            ).resolves.toMatchObject({ total: 1 });
        }
    });

    it("answers 404 to another manager", async () => {
        const { service } = createWorld();

        await expect(
            service.listRoomBlocks(OTHER_MANAGER, ROOM_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_FOUND });
        await expect(
            service.listUnitBlocks(OTHER_MANAGER, UNIT_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.UNIT_NOT_FOUND });
    });
});

describe("availabilityBlockService.deleteBlock", () => {
    it("deletes a block that has not started", async () => {
        const world = createWorld({
            roomBlock: buildBlock({ roomId: ROOM_ID }),
        });

        await expect(
            world.service.deleteBlock(MANAGER, BLOCK_ID),
        ).resolves.toEqual({
            id: BLOCK_ID,
            outcome: BLOCK_DELETE_OUTCOMES.DELETED,
        });
        expect(
            world.availabilityBlockRepository.roomBlocks.deleteById,
        ).toHaveBeenCalledWith(BLOCK_ID, TRANSACTION_CLIENT);
        expect(world.hotelRepository.lockForUpdate).toHaveBeenCalledWith(
            HOTEL_ID,
            TRANSACTION_CLIENT,
        );
        expect(world.availabilityCache.invalidateUnits).toHaveBeenCalledWith([
            UNIT_ID,
        ]);
    });

    it("deletes a block starting today", async () => {
        const world = createWorld({
            unitBlock: buildBlock({
                unitId: UNIT_ID,
                startAt: toDate("2026-12-10"),
            }),
        });

        await expect(
            world.service.deleteBlock(MANAGER, BLOCK_ID),
        ).resolves.toMatchObject({ outcome: BLOCK_DELETE_OUTCOMES.DELETED });
        expect(
            world.availabilityBlockRepository.unitBlocks.deleteById,
        ).toHaveBeenCalled();
    });

    it("ends a started block today and keeps the past nights", async () => {
        const world = createWorld({
            unitBlock: buildBlock({
                unitId: UNIT_ID,
                startAt: toDate("2026-12-05"),
                endAt: toDate("2026-12-15"),
            }),
        });

        const result = await world.service.deleteBlock(MANAGER, BLOCK_ID);

        expect(result).toMatchObject({
            id: BLOCK_ID,
            outcome: BLOCK_DELETE_OUTCOMES.ENDED,
            block: { startDate: "2026-12-05", endDate: "2026-12-10" },
        });
        expect(
            world.availabilityBlockRepository.unitBlocks.updateEnd,
        ).toHaveBeenCalledWith(
            BLOCK_ID,
            toDate("2026-12-10"),
            TRANSACTION_CLIENT,
        );
        expect(
            world.availabilityBlockRepository.unitBlocks.deleteById,
        ).not.toHaveBeenCalled();
    });

    it("refuses a block that already ended", async () => {
        const { service, availabilityCache } = createWorld({
            roomBlock: buildBlock({
                roomId: ROOM_ID,
                startAt: toDate("2026-12-01"),
                endAt: toDate("2026-12-10"),
            }),
        });

        await expect(
            service.deleteBlock(MANAGER, BLOCK_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.BLOCK_PAST });
        expect(availabilityCache.invalidateUnits).not.toHaveBeenCalled();
    });

    it("answers 404 BLOCK_NOT_FOUND to another manager and for an unknown block", async () => {
        const { service } = createWorld({
            roomBlock: buildBlock({ roomId: ROOM_ID }),
        });

        await expect(
            service.deleteBlock(OTHER_MANAGER, BLOCK_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.BLOCK_NOT_FOUND });
        await expect(
            service.deleteBlock(MANAGER, OTHER_ROOM_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.BLOCK_NOT_FOUND });
    });

    it("answers 409 INVALID_HOTEL_STATUS with the hotel under review", async () => {
        const { service } = createWorld({
            hotelStatus: HOTEL_STATUSES.UNDER_REVIEW,
            roomBlock: buildBlock({ roomId: ROOM_ID }),
        });

        await expect(
            service.deleteBlock(MANAGER, BLOCK_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_HOTEL_STATUS });
    });
});

describe("availabilityBlockService.getUnitCalendar", () => {
    const PERIOD = Object.freeze({ from: "2026-11-29", to: "2027-01-03" });

    it("returns rooms, blocks and occupying reservations of the period", async () => {
        const { service, availabilityBlockRepository, clock } = createWorld({
            unitBlock: buildBlock({ unitId: UNIT_ID }),
            roomBlock: buildBlock({ roomId: ROOM_ID }),
        });

        const calendar = await service.getUnitCalendar(
            ADDITIONAL_MANAGER,
            UNIT_ID,
            PERIOD,
        );

        const range = {
            checkIn: toDate(PERIOD.from),
            checkOut: toDate(PERIOD.to),
        };
        expect(calendar).toEqual({
            unitId: UNIT_ID,
            from: PERIOD.from,
            to: PERIOD.to,
            today: "2026-12-10",
            rooms: [
                {
                    id: ROOM_ID,
                    number: "101",
                    floor: 1,
                    status: "AVAILABLE",
                    roomTypeName: "Standard",
                    isRoomTypeActive: true,
                },
                {
                    id: OTHER_ROOM_ID,
                    number: "102",
                    floor: 1,
                    status: "MAINTENANCE",
                    roomTypeName: "Luxo",
                    isRoomTypeActive: false,
                },
            ],
            unitBlocks: [
                expect.objectContaining({
                    id: BLOCK_ID,
                    unitId: UNIT_ID,
                    startDate: "2026-12-20",
                    endDate: "2026-12-23",
                }),
            ],
            roomBlocks: [
                expect.objectContaining({ id: BLOCK_ID, roomId: ROOM_ID }),
            ],
            reservations: [
                {
                    id: "reservation-room-1",
                    roomId: ROOM_ID,
                    reservationCode: "RSV-0001",
                    checkIn: "2026-12-12",
                    checkOut: "2026-12-14",
                },
            ],
        });
        expect(
            availabilityBlockRepository.unitBlocks.listOverlapping,
        ).toHaveBeenCalledWith([UNIT_ID], range);
        expect(
            availabilityBlockRepository.roomBlocks.listOverlapping,
        ).toHaveBeenCalledWith([ROOM_ID, OTHER_ROOM_ID], range);
        expect(
            availabilityBlockRepository.listOccupyingReservationRooms,
        ).toHaveBeenCalledWith(UNIT_ID, range, clock.now());
    });

    it("answers 404 UNIT_NOT_FOUND to another manager, the admin and an unknown unit", async () => {
        const { service } = createWorld();

        for (const [user, unitId] of [
            [OTHER_MANAGER, UNIT_ID],
            [ADMIN, UNIT_ID],
            [MANAGER, HOTEL_ID],
        ]) {
            await expect(
                service.getUnitCalendar(user, unitId, PERIOD),
            ).rejects.toMatchObject({ code: ERROR_CODES.UNIT_NOT_FOUND });
        }
    });
});
