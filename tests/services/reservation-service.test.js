import { describe, expect, it, vi } from "vitest";
import { Decimal } from "../../src/generated/prisma/internal/prismaNamespace.ts";
import { ConflictError, ERROR_CODES } from "../../src/lib/errors.js";
import { RESERVATION_EVENT_TYPES } from "../../src/modules/reservations/reservation-events.js";
import { createPricingService } from "../../src/services/pricing-service.js";
import {
    createReservationService,
    toPublicReservation,
} from "../../src/services/reservation-service.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const ROOM_A = "11111111-1111-4111-8111-111111111111";
const ROOM_B = "22222222-2222-4222-8222-222222222222";
const HOLD_ID = "33333333-3333-4333-8333-333333333333";
const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const NOW = "2026-12-02T15:00:00.000Z";
const CUSTOMER = { id: "customer-1", role: "CUSTOMER" };

const HOLD = Object.freeze({
    holdId: HOLD_ID,
    unitId: UNIT_ID,
    roomIds: [ROOM_A, ROOM_B],
    checkIn: "2026-12-10",
    checkOut: "2026-12-12",
    expiresAt: "2026-12-02T15:15:00.000Z",
});

const UNIT = {
    id: UNIT_ID,
    name: "Unidade Centro",
    checkInTime: new Date("1970-01-01T14:00:00.000Z"),
};

const BOOKING_ROOMS = [
    {
        id: ROOM_A,
        number: "101",
        roomType: { name: "Standard", maxGuests: 2 },
        unit: UNIT,
    },
    {
        id: ROOM_B,
        number: "201",
        roomType: { name: "Luxo", maxGuests: 3 },
        unit: UNIT,
    },
];

const PRICING_ROOM_TYPE_ID = "abababab-abab-4bab-8bab-abababababab";
const PRICING_HOTEL_ID = "cdcdcdcd-cdcd-4dcd-8dcd-cdcdcdcdcdcd";

const PRICING_ROOMS = [
    {
        id: ROOM_A,
        unitId: UNIT_ID,
        roomTypeId: PRICING_ROOM_TYPE_ID,
        unit: { hotelId: PRICING_HOTEL_ID },
        roomType: { defaultPrice: new Decimal("200.00") },
        priceHistory: [],
        pricePeriods: [],
    },
    {
        id: ROOM_B,
        unitId: UNIT_ID,
        roomTypeId: PRICING_ROOM_TYPE_ID,
        unit: { hotelId: PRICING_HOTEL_ID },
        roomType: { defaultPrice: new Decimal("150.50") },
        priceHistory: [{ price: new Decimal("180.00") }],
        pricePeriods: [],
    },
];

function buildInput() {
    return {
        holdId: HOLD_ID,
        guests: [
            buildGuest({ roomId: ROOM_A }),
            buildGuest({ roomId: ROOM_B }),
            buildGuest({ roomId: ROOM_B, birthDate: "2020-03-01" }),
        ],
    };
}

function toStoredReservation(data, sequence) {
    return {
        id: `reservation-${sequence}`,
        createdAt: new Date(NOW),
        ...data,
        rooms: data.rooms.create.map((room, roomIndex) => ({
            id: `reservation-room-${sequence}-${roomIndex}`,
            ...room,
            nights: room.nights.create,
            guests: room.guests.create.map((guest, guestIndex) => ({
                id: `guest-${sequence}-${roomIndex}-${guestIndex}`,
                ...guest,
            })),
        })),
    };
}

function createMemoryReservationRepository() {
    const committed = [];
    let sequence = 0;
    return {
        committed,
        findRoomsForBooking: vi.fn(async (roomIds) =>
            BOOKING_ROOMS.filter((room) => roomIds.includes(room.id)),
        ),
        findByHoldId: vi.fn(
            async (userId, holdId) =>
                committed.find(
                    (reservation) =>
                        reservation.userId === userId &&
                        reservation.holdId === holdId,
                ) ?? null,
        ),
        create: vi.fn(async (data, client) => {
            sequence += 1;
            const reservation = toStoredReservation(data, sequence);
            client.staged.push(reservation);
            return reservation;
        }),
    };
}

function createTransactionRunner(repository) {
    return {
        run: vi.fn(async (work) => {
            const client = { staged: [] };
            const result = await work(client);
            repository.committed.push(...client.staged);
            return result;
        }),
    };
}

function createAvailabilityCache() {
    return { invalidateUnits: vi.fn(async () => {}) };
}

function createOverbookingService(limitReachedNights = []) {
    return {
        lockUnit: vi.fn(),
        assertWithinCommercialLimit: vi
            .fn()
            .mockResolvedValue({ limitReachedNights }),
    };
}

function createService(overrides = {}) {
    const clock = createFakeClock(NOW);
    const reservationRepository = createMemoryReservationRepository();
    const deps = {
        reservationRepository,
        reservationHoldService: {
            getActiveHold: vi.fn().mockResolvedValue(HOLD),
        },
        availabilityService: { assertRoomsAvailable: vi.fn() },
        overbookingService: createOverbookingService(),
        pricingService: createPricingService({
            pricingRepository: {
                findRoomsForPricing: vi.fn().mockResolvedValue(PRICING_ROOMS),
            },
            promotionRepository: {
                listApplicable: vi.fn().mockResolvedValue([]),
            },
        }),
        transactionRunner: createTransactionRunner(reservationRepository),
        reservationEvents: { publish: vi.fn() },
        availabilityCache: createAvailabilityCache(),
        generateCode: vi.fn().mockReturnValue("ABCD2345"),
        clock: clock.now,
        logger: { error: vi.fn() },
        ...overrides,
    };
    return { service: createReservationService(deps), ...deps };
}

function sumField(items, field) {
    return items
        .reduce((total, item) => total.plus(item[field]), new Decimal(0))
        .toFixed(2);
}

describe("ReservationService.createReservation", () => {
    it("creates a pending reservation with rooms of different types, snapshots and nights (RN027, RN030, RN031)", async () => {
        const {
            service,
            availabilityService,
            availabilityCache,
            reservationRepository,
        } = createService();

        const { reservation, isCreated } = await service.createReservation(
            CUSTOMER,
            buildInput(),
        );

        expect(availabilityCache.invalidateUnits).toHaveBeenCalledWith([
            UNIT_ID,
        ]);

        expect(isCreated).toBe(true);
        expect(reservation).toMatchObject({
            code: "ABCD2345",
            status: "PENDING_PAYMENT",
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            holdExpiresAt: HOLD.expiresAt,
        });
        expect(reservation.rooms).toHaveLength(2);
        expect(reservation.rooms[0]).toMatchObject({
            roomId: ROOM_A,
            roomNumber: "101",
            roomTypeName: "Standard",
            unitName: "Unidade Centro",
            basePrice: "200.00",
            subtotalAmount: "400.00",
            status: "PENDING_PAYMENT",
            nights: [
                {
                    stayDate: "2026-12-10",
                    appliedPrice: "200.00",
                    priceSource: "ROOM_TYPE",
                },
                {
                    stayDate: "2026-12-11",
                    appliedPrice: "200.00",
                    priceSource: "ROOM_TYPE",
                },
            ],
        });
        expect(reservation.rooms[1]).toMatchObject({
            roomId: ROOM_B,
            roomTypeName: "Luxo",
            basePrice: "180.00",
            subtotalAmount: "360.00",
        });
        expect(reservation.rooms[1].guests).toHaveLength(2);
        expect(reservation.rooms[0].guests[0]).not.toHaveProperty("cpf");
        expect(reservationRepository.committed[0]).toMatchObject({
            userId: CUSTOMER.id,
            holdId: HOLD_ID,
            holdExpiresAt: new Date(HOLD.expiresAt),
        });
        expect(availabilityService.assertRoomsAvailable).toHaveBeenCalledWith(
            [ROOM_A, ROOM_B],
            {
                checkIn: new Date("2026-12-10T00:00:00.000Z"),
                checkOut: new Date("2026-12-12T00:00:00.000Z"),
            },
            expect.objectContaining({ staged: expect.any(Array) }),
        );
    });

    it("keeps the reservation totals equal to the sum of its rooms (RN111)", async () => {
        const { service } = createService();

        const { reservation } = await service.createReservation(
            CUSTOMER,
            buildInput(),
        );

        expect(reservation.totals).toEqual({
            subtotalAmount: sumField(reservation.rooms, "subtotalAmount"),
            discountAmount: sumField(reservation.rooms, "discountAmount"),
            grossAmount: sumField(reservation.rooms, "grossAmount"),
            serviceFee: sumField(reservation.rooms, "serviceFee"),
            platformCommission: sumField(
                reservation.rooms,
                "platformCommission",
            ),
            totalAmount: sumField(reservation.rooms, "totalPrice"),
        });
        expect(reservation.totals.subtotalAmount).toBe("760.00");
    });

    it("publishes RESERVATION_CREATED after the commit", async () => {
        const { service, reservationEvents, reservationRepository } =
            createService();
        reservationEvents.publish.mockImplementation(async () => {
            expect(reservationRepository.committed).toHaveLength(1);
        });

        const { reservation } = await service.createReservation(
            CUSTOMER,
            buildInput(),
        );

        expect(reservationEvents.publish).toHaveBeenCalledWith(
            expect.objectContaining({
                type: RESERVATION_EVENT_TYPES.CREATED,
                reservationId: reservation.id,
                userId: CUSTOMER.id,
                code: "ABCD2345",
            }),
        );
    });

    it("answers 409 ROOM_NOT_AVAILABLE and writes nothing when a room was taken (RN036, RN037)", async () => {
        const { service, reservationRepository, reservationEvents } =
            createService({
                availabilityService: {
                    assertRoomsAvailable: vi
                        .fn()
                        .mockRejectedValue(
                            new ConflictError(
                                ERROR_CODES.ROOM_NOT_AVAILABLE,
                                "taken",
                            ),
                        ),
                },
            });

        await expect(
            service.createReservation(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
        expect(reservationRepository.create).not.toHaveBeenCalled();
        expect(reservationRepository.committed).toHaveLength(0);
        expect(reservationEvents.publish).not.toHaveBeenCalled();
    });

    it("answers 409 HOLD_EXPIRED without opening a transaction (RN035)", async () => {
        const { service, transactionRunner } = createService({
            reservationHoldService: {
                getActiveHold: vi
                    .fn()
                    .mockRejectedValue(
                        new ConflictError(ERROR_CODES.HOLD_EXPIRED, "expired"),
                    ),
            },
        });

        await expect(
            service.createReservation(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOLD_EXPIRED });
        expect(transactionRunner.run).not.toHaveBeenCalled();
    });

    it("returns the same reservation for the same hold without creating another", async () => {
        const { service, reservationRepository, reservationEvents } =
            createService();

        const first = await service.createReservation(CUSTOMER, buildInput());
        const second = await service.createReservation(CUSTOMER, buildInput());

        expect(second.isCreated).toBe(false);
        expect(second.reservation).toEqual(first.reservation);
        expect(reservationRepository.committed).toHaveLength(1);
        expect(reservationEvents.publish).toHaveBeenCalledTimes(1);
    });

    it("returns the reservation a concurrent request created with the same hold", async () => {
        const otherRepository = createMemoryReservationRepository();
        const shared = {
            reservationRepository: otherRepository,
            transactionRunner: createTransactionRunner(otherRepository),
        };
        const competitor = createService(shared);
        let competitorResult;
        const { service } = createService({
            ...shared,
            availabilityService: {
                assertRoomsAvailable: vi.fn(async () => {
                    competitorResult =
                        await competitor.service.createReservation(
                            CUSTOMER,
                            buildInput(),
                        );
                    throw new ConflictError(
                        ERROR_CODES.ROOM_NOT_AVAILABLE,
                        "taken",
                    );
                }),
            },
        });

        const result = await service.createReservation(CUSTOMER, buildInput());

        expect(result.isCreated).toBe(false);
        expect(result.reservation.id).toBe(competitorResult.reservation.id);
        expect(otherRepository.committed).toHaveLength(1);
    });

    it("retries with a new code when the generated code already exists", async () => {
        const generateCode = vi
            .fn()
            .mockReturnValueOnce("DUPL1CAT")
            .mockReturnValueOnce("ABCD2345");
        const { service, reservationRepository } = createService({
            generateCode,
        });
        const create = reservationRepository.create.getMockImplementation();
        reservationRepository.create.mockImplementationOnce(async () => {
            throw Object.assign(new Error("duplicate"), { code: "P2002" });
        });
        reservationRepository.create.mockImplementation(create);

        const { reservation } = await service.createReservation(
            CUSTOMER,
            buildInput(),
        );

        expect(reservation.code).toBe("ABCD2345");
        expect(reservationRepository.committed).toHaveLength(1);
    });

    it("gives up after the maximum number of code collisions", async () => {
        const { service, reservationRepository } = createService({
            maxAttempts: 2,
        });
        reservationRepository.create.mockRejectedValue(
            Object.assign(new Error("duplicate"), { code: "P2002" }),
        );

        await expect(
            service.createReservation(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({ code: "P2002" });
        expect(reservationRepository.create).toHaveBeenCalledTimes(2);
    });

    it("refuses a same-day check-in less than 1 hour away (RN019, RN020)", async () => {
        const { service, reservationRepository } = createService({
            reservationHoldService: {
                getActiveHold: vi.fn().mockResolvedValue({
                    ...HOLD,
                    checkIn: "2026-12-02",
                    checkOut: "2026-12-03",
                }),
            },
            reservationRepository: (() => {
                const repository = createMemoryReservationRepository();
                repository.findRoomsForBooking.mockResolvedValue(
                    BOOKING_ROOMS.map((room) => ({
                        ...room,
                        unit: {
                            ...UNIT,
                            checkInTime: new Date("1970-01-01T12:30:00.000Z"),
                        },
                    })),
                );
                return repository;
            })(),
        });

        await expect(
            service.createReservation(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_BOOKING_PERIOD });
        expect(reservationRepository.create).not.toHaveBeenCalled();
    });

    it("accepts a same-day check-in at least 1 hour away in the unit's time (RN019)", async () => {
        const { service } = createService({
            reservationHoldService: {
                getActiveHold: vi.fn().mockResolvedValue({
                    ...HOLD,
                    checkIn: "2026-12-02",
                    checkOut: "2026-12-03",
                }),
            },
        });

        const { reservation } = await service.createReservation(
            CUSTOMER,
            buildInput(),
        );

        expect(reservation.checkIn).toBe("2026-12-02");
    });

    it("refuses guests that exceed a room capacity and writes nothing (RN017)", async () => {
        const { service, reservationRepository } = createService();
        const input = {
            holdId: HOLD_ID,
            guests: [
                buildGuest({ roomId: ROOM_A }),
                buildGuest({ roomId: ROOM_A }),
                buildGuest({ roomId: ROOM_A }),
                buildGuest({ roomId: ROOM_B }),
            ],
        };

        await expect(
            service.createReservation(CUSTOMER, input),
        ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_GUEST_DATA });
        expect(reservationRepository.committed).toHaveLength(0);
    });

    it("answers 404 ROOM_NOT_FOUND when a held room left the catalog", async () => {
        const { service, reservationRepository } = createService();
        reservationRepository.findRoomsForBooking.mockResolvedValue([
            BOOKING_ROOMS[0],
        ]);

        await expect(
            service.createReservation(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_FOUND });
    });

    it("logs a failed event publication and still returns the reservation", async () => {
        const { service, reservationEvents, logger } = createService();
        reservationEvents.publish.mockRejectedValue(new Error("broker down"));

        const { isCreated } = await service.createReservation(
            CUSTOMER,
            buildInput(),
        );

        expect(isCreated).toBe(true);
        expect(logger.error).toHaveBeenCalledWith(
            "Failed to publish reservation event",
            expect.objectContaining({
                type: RESERVATION_EVENT_TYPES.CREATED,
            }),
        );
    });

    it("locks the unit, checks the rooms and then the commercial limit in the transaction (RN050, DT006)", async () => {
        const { service, availabilityService, overbookingService } =
            createService();

        await service.createReservation(CUSTOMER, buildInput());

        const range = {
            checkIn: new Date("2026-12-10T00:00:00.000Z"),
            checkOut: new Date("2026-12-12T00:00:00.000Z"),
        };
        expect(overbookingService.lockUnit).toHaveBeenCalledWith(
            UNIT_ID,
            expect.any(Object),
        );
        expect(
            overbookingService.assertWithinCommercialLimit,
        ).toHaveBeenCalledWith(
            { unitId: UNIT_ID, range, roomIds: HOLD.roomIds },
            expect.any(Object),
        );
        const [lockOrder] =
            overbookingService.lockUnit.mock.invocationCallOrder;
        const [roomOrder] =
            availabilityService.assertRoomsAvailable.mock.invocationCallOrder;
        const [limitOrder] =
            overbookingService.assertWithinCommercialLimit.mock
                .invocationCallOrder;
        expect(lockOrder).toBeLessThan(roomOrder);
        expect(roomOrder).toBeLessThan(limitOrder);
    });

    it("answers 409 OVERBOOKING_LIMIT_REACHED and writes nothing (RN050, RF070)", async () => {
        const overbookingService = createOverbookingService();
        overbookingService.assertWithinCommercialLimit.mockRejectedValue(
            new ConflictError(ERROR_CODES.OVERBOOKING_LIMIT_REACHED, "full"),
        );
        const { service, reservationRepository, reservationEvents } =
            createService({ overbookingService });

        await expect(
            service.createReservation(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({
            code: ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
        });
        expect(reservationRepository.committed).toHaveLength(0);
        expect(reservationEvents.publish).not.toHaveBeenCalled();
    });

    it("never shares a physical room even when overbooking allows more sales (DT006, RN049)", async () => {
        const { service, reservationRepository, overbookingService } =
            createService({
                availabilityService: {
                    assertRoomsAvailable: vi
                        .fn()
                        .mockRejectedValue(
                            new ConflictError(
                                ERROR_CODES.ROOM_NOT_AVAILABLE,
                                "taken",
                            ),
                        ),
                },
            });

        await expect(
            service.createReservation(CUSTOMER, buildInput()),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
        expect(
            overbookingService.assertWithinCommercialLimit,
        ).not.toHaveBeenCalled();
        expect(reservationRepository.committed).toHaveLength(0);
    });

    it("alerts once when the reservation makes the unit reach its limit (RN051, RF069)", async () => {
        const { service, reservationEvents } = createService({
            overbookingService: createOverbookingService(["2026-12-10"]),
        });

        const { reservation } = await service.createReservation(
            CUSTOMER,
            buildInput(),
        );
        await service.createReservation(CUSTOMER, buildInput());

        const alerts = reservationEvents.publish.mock.calls.filter(
            ([event]) =>
                event.type ===
                RESERVATION_EVENT_TYPES.OVERBOOKING_LIMIT_REACHED,
        );
        expect(alerts).toHaveLength(1);
        expect(alerts[0][0]).toMatchObject({
            unitId: UNIT_ID,
            reservationId: reservation.id,
            nights: ["2026-12-10"],
        });
    });

    it("does not alert while the unit stays below its limit", async () => {
        const { service, reservationEvents } = createService();

        await service.createReservation(CUSTOMER, buildInput());

        expect(reservationEvents.publish).toHaveBeenCalledTimes(1);
        expect(reservationEvents.publish).toHaveBeenCalledWith(
            expect.objectContaining({ type: RESERVATION_EVENT_TYPES.CREATED }),
        );
    });
});

const HOTEL_ID = "44444444-4444-4444-8444-444444444444";
const RESERVATION_ID = "55555555-5555-4555-8555-555555555555";
const OWNER = { id: "owner-1", role: "MANAGER" };
const ADDITIONAL_MANAGER = { id: "manager-2", role: "MANAGER" };
const ADMIN = { id: "admin-1", role: "ADMIN" };
const OTHER_CUSTOMER = { id: "customer-2", role: "CUSTOMER" };
const OTHER_MANAGER = { id: "manager-3", role: "MANAGER" };
const ACCESS_HOTEL = {
    id: HOTEL_ID,
    name: "Hotel Sol",
    ownerUserId: OWNER.id,
    managers: [{ userId: ADDITIONAL_MANAGER.id }],
};

function buildStoredDetail() {
    return {
        id: RESERVATION_ID,
        userId: CUSTOMER.id,
        code: "ABCD2345",
        status: "CONFIRMED",
        checkIn: new Date("2026-12-10T00:00:00.000Z"),
        checkOut: new Date("2026-12-12T00:00:00.000Z"),
        holdExpiresAt: null,
        subtotalAmount: new Decimal("400.00"),
        discountAmount: new Decimal("0.00"),
        grossAmount: new Decimal("400.00"),
        serviceFee: new Decimal("40.00"),
        platformCommission: new Decimal("40.00"),
        totalAmount: new Decimal("440.00"),
        createdAt: new Date(NOW),
        rooms: [
            {
                id: "reservation-room-1",
                roomId: ROOM_A,
                roomNumberSnapshot: "101",
                roomTypeNameSnapshot: "Standard",
                unitNameSnapshot: UNIT.name,
                basePriceSnapshot: new Decimal("200.00"),
                subtotalAmount: new Decimal("400.00"),
                discountAmount: new Decimal("0.00"),
                grossAmount: new Decimal("400.00"),
                serviceFee: new Decimal("40.00"),
                platformCommission: new Decimal("40.00"),
                totalPrice: new Decimal("440.00"),
                status: "CONFIRMED",
                nights: [],
                guests: [
                    {
                        id: "guest-1",
                        fullName: "Ana Souza",
                        birthDate: new Date("1990-01-01T00:00:00.000Z"),
                    },
                ],
                room: {
                    unit: {
                        id: UNIT_ID,
                        name: UNIT.name,
                        checkInTime: UNIT.checkInTime,
                        checkOutTime: new Date("1970-01-01T12:00:00.000Z"),
                        hotel: ACCESS_HOTEL,
                    },
                },
            },
        ],
    };
}

function buildStoredSummary() {
    return {
        id: RESERVATION_ID,
        code: "ABCD2345",
        status: "CONFIRMED",
        checkIn: new Date("2026-12-10T00:00:00.000Z"),
        checkOut: new Date("2026-12-12T00:00:00.000Z"),
        totalAmount: new Decimal("440.00"),
        createdAt: new Date(NOW),
        _count: { rooms: 2 },
        rooms: [
            {
                room: {
                    unit: {
                        id: UNIT_ID,
                        name: UNIT.name,
                        hotel: { id: HOTEL_ID, name: "Hotel Sol" },
                    },
                },
            },
        ],
    };
}

function createReadService() {
    const reservationRepository = {
        findByIdWithHotel: vi.fn().mockResolvedValue(buildStoredDetail()),
        listByUser: vi.fn().mockResolvedValue([buildStoredSummary()]),
        countByUser: vi.fn().mockResolvedValue(21),
        listByHotel: vi.fn().mockResolvedValue([buildStoredSummary()]),
        countByHotel: vi.fn().mockResolvedValue(1),
    };
    const hotelRepository = {
        findById: vi.fn().mockResolvedValue(ACCESS_HOTEL),
    };
    const service = createReservationService({
        reservationRepository,
        hotelRepository,
        availabilityCache: createAvailabilityCache(),
        clock: createFakeClock(NOW).now,
    });
    return { service, reservationRepository, hotelRepository };
}

describe("ReservationService.getReservation", () => {
    it.each([
        ["the customer who booked it", CUSTOMER],
        ["the hotel owner", OWNER],
        ["an additional manager", ADDITIONAL_MANAGER],
        ["an admin", ADMIN],
    ])("returns the reservation to %s", async (_label, user) => {
        const { service } = createReadService();

        const reservation = await service.getReservation(user, RESERVATION_ID);

        expect(reservation).toMatchObject({
            id: RESERVATION_ID,
            code: "ABCD2345",
            checkIn: "2026-12-10",
            totals: { totalAmount: "440.00" },
            unit: {
                id: UNIT_ID,
                name: UNIT.name,
                checkInTime: "14:00",
                checkOutTime: "12:00",
            },
            hotel: { id: HOTEL_ID, name: "Hotel Sol" },
            cancellationPolicy: {
                refundDeadline: "2026-12-09T17:00:00.000Z",
                isRefundable: true,
            },
        });
        expect(reservation.rooms[0].guests).toEqual([
            { id: "guest-1", fullName: "Ana Souza", birthDate: "1990-01-01" },
        ]);
        expect(reservation).not.toHaveProperty("userId");
        expect(reservation.rooms[0]).not.toHaveProperty("room");
    });

    it.each([
        ["another customer", OTHER_CUSTOMER],
        ["a manager of another hotel", OTHER_MANAGER],
    ])("answers 404 RESERVATION_NOT_FOUND to %s", async (_label, user) => {
        const { service } = createReadService();

        await expect(
            service.getReservation(user, RESERVATION_ID),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_NOT_FOUND,
        });
    });

    it("tells each room whether it was already reviewed", async () => {
        const { service, reservationRepository } = createReadService();
        const stored = buildStoredDetail();
        stored.rooms.push({
            ...stored.rooms[0],
            id: "reservation-room-2",
            review: { id: "review-1" },
        });
        reservationRepository.findByIdWithHotel.mockResolvedValue(stored);

        const reservation = await service.getReservation(
            CUSTOMER,
            RESERVATION_ID,
        );

        expect(reservation.rooms.map(({ review }) => review)).toEqual([
            null,
            { id: "review-1" },
        ]);
    });

    it("closes the refund 24 hours before the check-in time of the unit (RN039)", async () => {
        const { service, reservationRepository } = createReadService();
        const stored = buildStoredDetail();
        stored.checkIn = new Date("2026-12-03T00:00:00.000Z");
        stored.checkOut = new Date("2026-12-05T00:00:00.000Z");
        reservationRepository.findByIdWithHotel.mockResolvedValue(stored);

        const reservation = await service.getReservation(
            CUSTOMER,
            RESERVATION_ID,
        );

        expect(reservation.cancellationPolicy).toEqual({
            refundDeadline: "2026-12-02T17:00:00.000Z",
            isRefundable: true,
        });
        stored.rooms[0].room.unit.checkInTime = new Date(
            "1970-01-01T11:00:00.000Z",
        );

        const late = await service.getReservation(CUSTOMER, RESERVATION_ID);

        expect(late.cancellationPolicy).toEqual({
            refundDeadline: "2026-12-02T14:00:00.000Z",
            isRefundable: false,
        });
    });

    it("answers 404 when the reservation does not exist", async () => {
        const { service, reservationRepository } = createReadService();
        reservationRepository.findByIdWithHotel.mockResolvedValue(null);

        await expect(
            service.getReservation(CUSTOMER, RESERVATION_ID),
        ).rejects.toMatchObject({ code: ERROR_CODES.RESERVATION_NOT_FOUND });
    });
});

describe("ReservationService.listCustomerReservations", () => {
    it("lists only the customer reservations with the page meta", async () => {
        const { service, reservationRepository } = createReadService();

        const result = await service.listCustomerReservations(CUSTOMER, {
            page: 2,
            pageSize: 20,
            status: "CONFIRMED",
        });

        expect(reservationRepository.listByUser).toHaveBeenCalledWith(
            CUSTOMER.id,
            { status: "CONFIRMED" },
            { skip: 20, take: 20 },
        );
        expect(reservationRepository.countByUser).toHaveBeenCalledWith(
            CUSTOMER.id,
            { status: "CONFIRMED" },
        );
        expect(result).toEqual({
            items: [
                {
                    id: RESERVATION_ID,
                    code: "ABCD2345",
                    status: "CONFIRMED",
                    checkIn: "2026-12-10",
                    checkOut: "2026-12-12",
                    holdExpiresAt: null,
                    totalAmount: "440.00",
                    roomCount: 2,
                    unit: { id: UNIT_ID, name: UNIT.name },
                    hotel: { id: HOTEL_ID, name: "Hotel Sol" },
                    createdAt: NOW,
                },
            ],
            page: 2,
            pageSize: 20,
            total: 21,
        });
    });

    it("filters by tab with today in São Paulo and the current instant", async () => {
        const { service, reservationRepository } = createReadService();

        await service.listCustomerReservations(CUSTOMER, {
            page: 1,
            pageSize: 20,
            tab: "upcoming",
        });

        const filters = {
            status: undefined,
            tab: "upcoming",
            today: new Date("2026-12-02T00:00:00.000Z"),
            now: new Date(NOW),
        };
        expect(reservationRepository.listByUser).toHaveBeenCalledWith(
            CUSTOMER.id,
            filters,
            { skip: 0, take: 20 },
        );
        expect(reservationRepository.countByUser).toHaveBeenCalledWith(
            CUSTOMER.id,
            filters,
        );
    });
});

describe("ReservationService.listHotelReservations", () => {
    it.each([
        ["the owner", OWNER],
        ["an additional manager", ADDITIONAL_MANAGER],
    ])(
        "lists the hotel reservations with unit, period and status filters for %s",
        async (_label, user) => {
            const { service, reservationRepository } = createReadService();

            const result = await service.listHotelReservations(user, HOTEL_ID, {
                page: 1,
                pageSize: 10,
                status: "CONFIRMED",
                unitId: UNIT_ID,
                from: "2026-12-01",
                to: "2026-12-31",
            });

            const filters = {
                status: "CONFIRMED",
                unitId: UNIT_ID,
                from: new Date("2026-12-01T00:00:00.000Z"),
                to: new Date("2026-12-31T00:00:00.000Z"),
            };
            expect(reservationRepository.listByHotel).toHaveBeenCalledWith(
                HOTEL_ID,
                filters,
                { skip: 0, take: 10 },
            );
            expect(reservationRepository.countByHotel).toHaveBeenCalledWith(
                HOTEL_ID,
                filters,
            );
            expect(result).toMatchObject({ page: 1, pageSize: 10, total: 1 });
            expect(result.items).toHaveLength(1);
        },
    );

    it("passes no period when it is absent", async () => {
        const { service, reservationRepository } = createReadService();

        await service.listHotelReservations(OWNER, HOTEL_ID, {
            page: 1,
            pageSize: 20,
        });

        expect(reservationRepository.countByHotel).toHaveBeenCalledWith(
            HOTEL_ID,
            { status: undefined, unitId: undefined },
        );
    });

    it.each([
        ["a manager of another hotel", OTHER_MANAGER],
        ["an admin", ADMIN],
    ])("answers 404 HOTEL_NOT_FOUND to %s", async (_label, user) => {
        const { service, reservationRepository } = createReadService();

        await expect(
            service.listHotelReservations(user, HOTEL_ID, {
                page: 1,
                pageSize: 20,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
        expect(reservationRepository.listByHotel).not.toHaveBeenCalled();
    });

    it("answers 404 HOTEL_NOT_FOUND when the hotel does not exist", async () => {
        const { service, hotelRepository } = createReadService();
        hotelRepository.findById.mockResolvedValue(null);

        await expect(
            service.listHotelReservations(OWNER, HOTEL_ID, {
                page: 1,
                pageSize: 20,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
    });
});

const ROOM_ITEM_A = "66666666-6666-4666-8666-666666666666";
const ROOM_ITEM_B = "77777777-7777-4777-8777-777777777777";
const FOREIGN_ROOM_ITEM = "88888888-8888-4888-8888-888888888888";
const CHECK_IN_INSTANT = "2026-12-10T17:00:00.000Z";
const CANCEL_REASON = "Mudança de planos";

function hoursBeforeCheckIn(hours, minutes = 0) {
    const offset = (hours * 60 + minutes) * 60 * 1000;
    return new Date(new Date(CHECK_IN_INSTANT).getTime() - offset);
}

const ROOM_ITEM_CREATED_AT = new Date("2026-12-01T10:00:00.000Z");

function createRefundRequester() {
    return {
        requestRoomRefunds: vi.fn(async (_reservationId, rooms) =>
            rooms.map(({ reservationRoomId }) => `refund-${reservationRoomId}`),
        ),
        dispatchRefunds: vi.fn(async () => {}),
    };
}

function buildCancellableRoom(id, status = "CONFIRMED") {
    return {
        id,
        status,
        totalPrice: new Decimal("440.00"),
        createdAt: ROOM_ITEM_CREATED_AT,
        room: {
            unit: {
                id: UNIT_ID,
                checkInTime: UNIT.checkInTime,
                hotel: ACCESS_HOTEL,
            },
        },
    };
}

function buildCancellationTarget(rooms) {
    return {
        id: RESERVATION_ID,
        userId: CUSTOMER.id,
        status: "CONFIRMED",
        checkIn: new Date("2026-12-10T00:00:00.000Z"),
        rooms,
    };
}

function createCancellationService({
    rooms = [
        buildCancellableRoom(ROOM_ITEM_A),
        buildCancellableRoom(ROOM_ITEM_B),
    ],
    now = hoursBeforeCheckIn(72),
} = {}) {
    const clock = createFakeClock(now);
    const reservationRepository = {
        lockForUpdate: vi.fn(),
        findForCancellation: vi
            .fn()
            .mockResolvedValue(buildCancellationTarget(rooms)),
        cancelRoomIfActive: vi.fn().mockResolvedValue(true),
        updateStatus: vi.fn(),
        findByIdWithHotel: vi.fn().mockResolvedValue(buildStoredDetail()),
    };
    const transactionRunner = {
        run: vi.fn(async (work) => work({ transaction: true })),
    };
    const reservationEvents = { publish: vi.fn() };
    const availabilityCache = createAvailabilityCache();
    const refunds = createRefundRequester();
    const service = createReservationService({
        reservationRepository,
        transactionRunner,
        reservationEvents,
        refunds,
        availabilityCache,
        clock: clock.now,
        logger: { error: vi.fn() },
    });
    return {
        service,
        reservationRepository,
        reservationEvents,
        refunds,
        availabilityCache,
        clock,
    };
}

function cancelInput(reservationRoomId = ROOM_ITEM_A) {
    return { reservationRoomId, reason: CANCEL_REASON };
}

function publishedTypes(reservationEvents) {
    return reservationEvents.publish.mock.calls.map(([event]) => event.type);
}

describe("ReservationService.cancelReservationRoom", () => {
    it("cancels one room inside the transaction and keeps the reservation partially cancelled (RN044)", async () => {
        const { service, reservationRepository, availabilityCache } =
            createCancellationService();

        const result = await service.cancelReservationRoom(
            CUSTOMER,
            RESERVATION_ID,
            cancelInput(),
        );

        expect(availabilityCache.invalidateUnits).toHaveBeenCalledWith([
            UNIT_ID,
        ]);

        expect(reservationRepository.lockForUpdate).toHaveBeenCalledWith(
            RESERVATION_ID,
            { transaction: true },
        );
        expect(reservationRepository.cancelRoomIfActive).toHaveBeenCalledWith(
            {
                reservationRoomId: ROOM_ITEM_A,
                cancelledAt: hoursBeforeCheckIn(72),
                reason: CANCEL_REASON,
                cancelledByUserId: CUSTOMER.id,
            },
            { transaction: true },
        );
        expect(reservationRepository.updateStatus).toHaveBeenCalledWith(
            RESERVATION_ID,
            "PARTIALLY_CANCELLED",
            { transaction: true },
        );
        expect(result.reservation.id).toBe(RESERVATION_ID);
        expect(result.cancellation).toEqual({
            reservationRoomId: ROOM_ITEM_A,
            isAlreadyCancelled: false,
            isRefundable: true,
            refundAmount: "440.00",
        });
    });

    it("cancels the reservation when the last active room leaves", async () => {
        const { service, reservationRepository } = createCancellationService({
            rooms: [
                buildCancellableRoom(ROOM_ITEM_A),
                buildCancellableRoom(ROOM_ITEM_B, "CANCELLED"),
            ],
        });

        await service.cancelReservationRoom(
            CUSTOMER,
            RESERVATION_ID,
            cancelInput(),
        );

        expect(reservationRepository.updateStatus).toHaveBeenCalledWith(
            RESERVATION_ID,
            "CANCELLED",
            { transaction: true },
        );
    });

    it("publishes the cancellation and the refund of the room total price after the commit (RN078, RN112)", async () => {
        const { service, reservationEvents } = createCancellationService();

        await service.cancelReservationRoom(
            CUSTOMER,
            RESERVATION_ID,
            cancelInput(),
        );

        expect(reservationEvents.publish).toHaveBeenCalledWith(
            expect.objectContaining({
                type: RESERVATION_EVENT_TYPES.ROOM_CANCELLED,
                reservationId: RESERVATION_ID,
                reservationRoomId: ROOM_ITEM_A,
                userId: CUSTOMER.id,
                cancelledByUserId: CUSTOMER.id,
                cancelledByRole: "CUSTOMER",
                reservationStatus: "PARTIALLY_CANCELLED",
                reason: CANCEL_REASON,
            }),
        );
        expect(reservationEvents.publish).toHaveBeenCalledWith(
            expect.objectContaining({
                type: RESERVATION_EVENT_TYPES.REFUND_REQUESTED,
                reservationRoomId: ROOM_ITEM_A,
                userId: CUSTOMER.id,
                amount: "440.00",
            }),
        );
    });

    it("creates the refund inside the transaction and queues it after the commit (RF092)", async () => {
        const { service, refunds } = createCancellationService();

        await service.cancelReservationRoom(
            CUSTOMER,
            RESERVATION_ID,
            cancelInput(),
        );

        expect(refunds.requestRoomRefunds).toHaveBeenCalledWith(
            RESERVATION_ID,
            [
                {
                    reservationRoomId: ROOM_ITEM_A,
                    createdAt: ROOM_ITEM_CREATED_AT,
                    amount: "440.00",
                },
            ],
            { transaction: true },
        );
        expect(refunds.dispatchRefunds).toHaveBeenCalledWith([
            `refund-${ROOM_ITEM_A}`,
        ]);
    });

    it("creates no refund when the customer cancels less than 24 hours before check-in", async () => {
        const { service, refunds } = createCancellationService({
            now: hoursBeforeCheckIn(23),
        });

        await service.cancelReservationRoom(
            CUSTOMER,
            RESERVATION_ID,
            cancelInput(),
        );

        expect(refunds.requestRoomRefunds).not.toHaveBeenCalled();
        expect(refunds.dispatchRefunds).toHaveBeenCalledWith([]);
    });

    it.each([
        ["24h01", hoursBeforeCheckIn(24, 1), true],
        ["24h00", hoursBeforeCheckIn(24), true],
        ["23h59", hoursBeforeCheckIn(23, 59), false],
    ])(
        "lets the customer cancel %s before the unit check-in time with refund = %s (RN039, RN077)",
        async (_label, now, isRefundable) => {
            const { service, reservationRepository, reservationEvents } =
                createCancellationService({ now });

            const { cancellation } = await service.cancelReservationRoom(
                CUSTOMER,
                RESERVATION_ID,
                cancelInput(),
            );

            expect(reservationRepository.cancelRoomIfActive).toHaveBeenCalled();
            expect(cancellation.isRefundable).toBe(isRefundable);
            expect(cancellation.refundAmount).toBe(
                isRefundable ? "440.00" : "0.00",
            );
            expect(
                publishedTypes(reservationEvents).includes(
                    RESERVATION_EVENT_TYPES.REFUND_REQUESTED,
                ),
            ).toBe(isRefundable);
        },
    );

    it.each([
        ["the hotel owner", OWNER],
        ["an additional manager", ADDITIONAL_MANAGER],
    ])(
        "lets %s cancel 49 hours before check-in with full refund (RN040)",
        async (_label, manager) => {
            const { service, reservationRepository } =
                createCancellationService({ now: hoursBeforeCheckIn(49) });

            const { cancellation } = await service.cancelReservationRoom(
                manager,
                RESERVATION_ID,
                cancelInput(),
            );

            expect(
                reservationRepository.cancelRoomIfActive,
            ).toHaveBeenCalledWith(
                expect.objectContaining({ cancelledByUserId: manager.id }),
                { transaction: true },
            );
            expect(cancellation.refundAmount).toBe("440.00");
        },
    );

    it("refuses a manager cancellation 47 hours before check-in (RN040)", async () => {
        const { service, reservationRepository, reservationEvents } =
            createCancellationService({ now: hoursBeforeCheckIn(47) });

        await expect(
            service.cancelReservationRoom(OWNER, RESERVATION_ID, cancelInput()),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_CANNOT_BE_CANCELLED,
        });
        expect(reservationRepository.cancelRoomIfActive).not.toHaveBeenCalled();
        expect(reservationEvents.publish).not.toHaveBeenCalled();
    });

    it("answers the current state without writing or publishing when the room is already cancelled", async () => {
        const { service, reservationRepository, reservationEvents } =
            createCancellationService({
                rooms: [
                    buildCancellableRoom(ROOM_ITEM_A, "CANCELLED"),
                    buildCancellableRoom(ROOM_ITEM_B),
                ],
            });

        const result = await service.cancelReservationRoom(
            CUSTOMER,
            RESERVATION_ID,
            cancelInput(),
        );

        expect(result.cancellation).toEqual({
            reservationRoomId: ROOM_ITEM_A,
            isAlreadyCancelled: true,
            isRefundable: false,
            refundAmount: "0.00",
        });
        expect(reservationRepository.cancelRoomIfActive).not.toHaveBeenCalled();
        expect(reservationRepository.updateStatus).not.toHaveBeenCalled();
        expect(reservationEvents.publish).not.toHaveBeenCalled();
    });

    it("cancels an unpaid room without refund", async () => {
        const { service, reservationEvents } = createCancellationService({
            rooms: [buildCancellableRoom(ROOM_ITEM_A, "PENDING_PAYMENT")],
        });

        const { cancellation } = await service.cancelReservationRoom(
            CUSTOMER,
            RESERVATION_ID,
            cancelInput(),
        );

        expect(cancellation.isRefundable).toBe(false);
        expect(cancellation.refundAmount).toBe("0.00");
        expect(publishedTypes(reservationEvents)).toEqual([
            RESERVATION_EVENT_TYPES.ROOM_CANCELLED,
        ]);
    });

    it.each(["COMPLETED", "NO_SHOW"])(
        "refuses to cancel a %s room",
        async (status) => {
            const { service } = createCancellationService({
                rooms: [buildCancellableRoom(ROOM_ITEM_A, status)],
            });

            await expect(
                service.cancelReservationRoom(
                    CUSTOMER,
                    RESERVATION_ID,
                    cancelInput(),
                ),
            ).rejects.toMatchObject({
                code: ERROR_CODES.RESERVATION_CANNOT_BE_CANCELLED,
            });
        },
    );

    it("answers 404 RESERVATION_ROOM_NOT_FOUND for a room of another reservation", async () => {
        const { service, reservationRepository } = createCancellationService();

        await expect(
            service.cancelReservationRoom(
                CUSTOMER,
                RESERVATION_ID,
                cancelInput(FOREIGN_ROOM_ITEM),
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_ROOM_NOT_FOUND,
        });
        expect(reservationRepository.cancelRoomIfActive).not.toHaveBeenCalled();
    });

    it.each([
        ["another customer", OTHER_CUSTOMER],
        ["a manager of another hotel", OTHER_MANAGER],
    ])("answers 404 RESERVATION_NOT_FOUND to %s", async (_label, user) => {
        const { service, reservationRepository } = createCancellationService();

        await expect(
            service.cancelReservationRoom(user, RESERVATION_ID, cancelInput()),
        ).rejects.toMatchObject({ code: ERROR_CODES.RESERVATION_NOT_FOUND });
        expect(reservationRepository.cancelRoomIfActive).not.toHaveBeenCalled();
    });

    it("answers 404 RESERVATION_NOT_FOUND when the reservation does not exist", async () => {
        const { service, reservationRepository } = createCancellationService();
        reservationRepository.findForCancellation.mockResolvedValue(null);

        await expect(
            service.cancelReservationRoom(
                CUSTOMER,
                RESERVATION_ID,
                cancelInput(),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.RESERVATION_NOT_FOUND });
    });

    it("keeps the cancellation when publishing an event fails", async () => {
        const { service, reservationEvents } = createCancellationService();
        reservationEvents.publish.mockRejectedValue(new Error("broker down"));

        const { cancellation } = await service.cancelReservationRoom(
            CUSTOMER,
            RESERVATION_ID,
            cancelInput(),
        );

        expect(cancellation.isRefundable).toBe(true);
    });
});

const OTHER_UNIT_ID = "99999999-9999-4999-8999-999999999999";

function buildChangeRoom(id, roomId, number, status = "CONFIRMED") {
    return {
        id,
        roomId,
        roomNumberSnapshot: number,
        status,
        totalPrice: new Decimal("440.00"),
        createdAt: ROOM_ITEM_CREATED_AT,
        room: {
            roomType: { maxGuests: 2 },
            unit: { id: UNIT_ID, checkInTime: UNIT.checkInTime },
        },
    };
}

function buildChangeTarget(overrides = {}) {
    return {
        id: RESERVATION_ID,
        userId: CUSTOMER.id,
        status: "CONFIRMED",
        checkIn: new Date("2026-12-10T00:00:00.000Z"),
        rooms: [
            buildChangeRoom(ROOM_ITEM_A, ROOM_A, "101"),
            buildChangeRoom(ROOM_ITEM_B, ROOM_B, "201"),
        ],
        ...overrides,
    };
}

function createChangeService({
    target = buildChangeTarget(),
    now = hoursBeforeCheckIn(72),
    bookingRooms = BOOKING_ROOMS,
    overbookingService = createOverbookingService(),
    auditLogger = { recordAdminAction: vi.fn() },
} = {}) {
    const clock = createFakeClock(now);
    const reservationRepository = {
        lockForUpdate: vi.fn(),
        findForChange: vi.fn().mockResolvedValue(target),
        findAuditSnapshot: vi
            .fn()
            .mockResolvedValueOnce(buildAuditSnapshot())
            .mockResolvedValueOnce(
                buildAuditSnapshot({
                    status: "PENDING_PAYMENT",
                    checkIn: new Date("2026-12-12T00:00:00.000Z"),
                    checkOut: new Date("2026-12-14T00:00:00.000Z"),
                    totalAmount: new Decimal("836.00"),
                }),
            ),
        findRoomsForBooking: vi.fn(async (roomIds) =>
            bookingRooms.filter((room) => roomIds.includes(room.id)),
        ),
        cancelRoomsForChange: vi.fn().mockResolvedValue(2),
        applyStayChange: vi.fn(),
        replaceGuests: vi.fn().mockResolvedValue(3),
        findByIdWithHotel: vi.fn().mockResolvedValue(buildStoredDetail()),
    };
    const availabilityService = { assertRoomsAvailable: vi.fn() };
    const reservationEvents = { publish: vi.fn() };
    const availabilityCache = createAvailabilityCache();
    const refunds = createRefundRequester();
    const service = createReservationService({
        reservationRepository,
        availabilityService,
        availabilityCache,
        overbookingService,
        pricingService: createPricingService({
            pricingRepository: {
                findRoomsForPricing: vi.fn().mockResolvedValue(PRICING_ROOMS),
            },
            promotionRepository: {
                listApplicable: vi.fn().mockResolvedValue([]),
            },
        }),
        transactionRunner: {
            run: vi.fn(async (work) => work({ transaction: true })),
        },
        auditLogger,
        reservationEvents,
        refunds,
        clock: clock.now,
        logger: { error: vi.fn() },
    });
    return {
        service,
        reservationRepository,
        availabilityService,
        overbookingService,
        reservationEvents,
        refunds,
        availabilityCache,
        auditLogger,
    };
}

function buildAuditSnapshot(overrides = {}) {
    return {
        status: "CONFIRMED",
        checkIn: new Date("2026-12-10T00:00:00.000Z"),
        checkOut: new Date("2026-12-12T00:00:00.000Z"),
        totalAmount: new Decimal("880.00"),
        rooms: [
            { roomId: ROOM_A, status: "CONFIRMED", _count: { guests: 2 } },
            { roomId: ROOM_B, status: "CONFIRMED", _count: { guests: 1 } },
            { roomId: "room-old", status: "CANCELLED", _count: { guests: 4 } },
        ],
        ...overrides,
    };
}

function buildStayChangeInput(overrides = {}) {
    return {
        checkIn: "2026-12-12",
        checkOut: "2026-12-14",
        roomIds: [ROOM_A, ROOM_B],
        guests: [
            buildGuest({ roomId: ROOM_A }),
            buildGuest({ roomId: ROOM_B }),
        ],
        ...overrides,
    };
}

function buildGuestChangeInput() {
    return {
        guests: [
            buildGuest({ roomId: ROOM_A }),
            buildGuest({ roomId: ROOM_A }),
            buildGuest({ roomId: ROOM_B }),
        ],
    };
}

describe("ReservationService.changeReservation", () => {
    it("revalidates the new stay excluding the reservation itself (RN036, RN041)", async () => {
        const { service, availabilityService } = createChangeService();

        await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildStayChangeInput(),
        );

        expect(availabilityService.assertRoomsAvailable).toHaveBeenCalledWith(
            [ROOM_A, ROOM_B],
            {
                checkIn: new Date("2026-12-12T00:00:00.000Z"),
                checkOut: new Date("2026-12-14T00:00:00.000Z"),
            },
            { transaction: true },
            { excludeReservationId: RESERVATION_ID },
        );
    });

    it("cancels the previous rooms and stores the new stay with the new price, waiting for payment (RN043)", async () => {
        const { service, reservationRepository, availabilityCache } =
            createChangeService();

        const result = await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildStayChangeInput(),
        );

        expect(availabilityCache.invalidateUnits).toHaveBeenCalledWith([
            UNIT_ID,
        ]);

        expect(reservationRepository.cancelRoomsForChange).toHaveBeenCalledWith(
            {
                reservationRoomIds: [ROOM_ITEM_A, ROOM_ITEM_B],
                cancelledAt: hoursBeforeCheckIn(72),
                reason: "Alteração da reserva.",
                cancelledByUserId: CUSTOMER.id,
            },
            { transaction: true },
        );
        const [reservationId, data] =
            reservationRepository.applyStayChange.mock.calls[0];
        expect(reservationId).toBe(RESERVATION_ID);
        expect(data).toMatchObject({
            checkIn: new Date("2026-12-12T00:00:00.000Z"),
            checkOut: new Date("2026-12-14T00:00:00.000Z"),
            status: "PENDING_PAYMENT",
            holdExpiresAt: new Date(
                hoursBeforeCheckIn(72).getTime() + 15 * 60 * 1000,
            ),
        });
        expect(data.subtotalAmount).toBe("760.00");
        expect(data.totalAmount).toBe("836.00");
        expect(data.rooms.create).toHaveLength(2);
        expect(data.rooms.create[0]).toMatchObject({
            roomId: ROOM_A,
            status: "PENDING_PAYMENT",
        });
        expect(data.rooms.create[0].nights.create).toHaveLength(2);
        expect(result.change).toEqual({
            type: "STAY",
            refunds: [
                { reservationRoomId: ROOM_ITEM_A, amount: "440.00" },
                { reservationRoomId: ROOM_ITEM_B, amount: "440.00" },
            ],
        });
    });

    it("publishes the change and one refund per paid room after the commit (RN078, RN112)", async () => {
        const { service, reservationEvents } = createChangeService();

        await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildStayChangeInput(),
        );

        expect(reservationEvents.publish).toHaveBeenCalledWith(
            expect.objectContaining({
                type: RESERVATION_EVENT_TYPES.CHANGED,
                reservationId: RESERVATION_ID,
                changeType: "STAY",
                reservationStatus: "PENDING_PAYMENT",
            }),
        );
        expect(publishedTypes(reservationEvents)).toEqual([
            RESERVATION_EVENT_TYPES.CHANGED,
            RESERVATION_EVENT_TYPES.REFUND_REQUESTED,
            RESERVATION_EVENT_TYPES.REFUND_REQUESTED,
        ]);
    });

    it("creates one refund per paid room in the change transaction (RN043, RF092)", async () => {
        const { service, refunds } = createChangeService();

        await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildStayChangeInput(),
        );

        expect(refunds.requestRoomRefunds).toHaveBeenCalledWith(
            RESERVATION_ID,
            [ROOM_ITEM_A, ROOM_ITEM_B].map((reservationRoomId) => ({
                reservationRoomId,
                createdAt: ROOM_ITEM_CREATED_AT,
                amount: "440.00",
            })),
            { transaction: true },
        );
        expect(refunds.dispatchRefunds).toHaveBeenCalledWith([
            `refund-${ROOM_ITEM_A}`,
            `refund-${ROOM_ITEM_B}`,
        ]);
    });

    it("answers 409 ROOM_NOT_AVAILABLE and writes nothing when the new stay conflicts (RN037)", async () => {
        const {
            service,
            availabilityService,
            reservationRepository,
            reservationEvents,
        } = createChangeService();
        availabilityService.assertRoomsAvailable.mockRejectedValue(
            new ConflictError(ERROR_CODES.ROOM_NOT_AVAILABLE, "Ocupado."),
        );

        await expect(
            service.changeReservation(
                CUSTOMER,
                RESERVATION_ID,
                buildStayChangeInput(),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
        expect(
            reservationRepository.cancelRoomsForChange,
        ).not.toHaveBeenCalled();
        expect(reservationRepository.applyStayChange).not.toHaveBeenCalled();
        expect(reservationEvents.publish).not.toHaveBeenCalled();
    });

    it("answers 409 RESERVATION_CANNOT_BE_CHANGED less than 24 hours before check-in (RN041, RN042)", async () => {
        const { service, reservationRepository } = createChangeService({
            now: hoursBeforeCheckIn(23, 59),
        });

        await expect(
            service.changeReservation(
                CUSTOMER,
                RESERVATION_ID,
                buildGuestChangeInput(),
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
        });
        expect(reservationRepository.replaceGuests).not.toHaveBeenCalled();
    });

    it("accepts a change exactly 24 hours before check-in", async () => {
        const { service, reservationRepository } = createChangeService({
            now: hoursBeforeCheckIn(24),
        });

        await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildGuestChangeInput(),
        );

        expect(reservationRepository.replaceGuests).toHaveBeenCalled();
    });

    it("answers 409 RESERVATION_CANNOT_BE_CHANGED for a reservation waiting for payment", async () => {
        const { service } = createChangeService({
            target: buildChangeTarget({
                status: "PENDING_PAYMENT",
                rooms: [
                    buildChangeRoom(
                        ROOM_ITEM_A,
                        ROOM_A,
                        "101",
                        "PENDING_PAYMENT",
                    ),
                ],
            }),
        });

        await expect(
            service.changeReservation(
                CUSTOMER,
                RESERVATION_ID,
                buildGuestChangeInput(),
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
        });
    });

    it("replaces only the guests of the active rooms without touching the price (RN042)", async () => {
        const {
            service,
            reservationRepository,
            availabilityService,
            reservationEvents,
            availabilityCache,
        } = createChangeService();

        const result = await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildGuestChangeInput(),
        );

        expect(availabilityCache.invalidateUnits).not.toHaveBeenCalled();

        const [input, client] =
            reservationRepository.replaceGuests.mock.calls[0];
        expect(client).toEqual({ transaction: true });
        expect(input.reservationRoomIds).toEqual([ROOM_ITEM_A, ROOM_ITEM_B]);
        expect(input.replacedAt).toEqual(hoursBeforeCheckIn(72));
        expect(
            input.guests.map(({ reservationRoomId }) => reservationRoomId),
        ).toEqual([ROOM_ITEM_A, ROOM_ITEM_A, ROOM_ITEM_B]);
        expect(input.guests[0].birthDate).toEqual(
            new Date("1990-05-20T00:00:00.000Z"),
        );
        expect(reservationRepository.applyStayChange).not.toHaveBeenCalled();
        expect(
            reservationRepository.cancelRoomsForChange,
        ).not.toHaveBeenCalled();
        expect(availabilityService.assertRoomsAvailable).not.toHaveBeenCalled();
        expect(result.change).toEqual({ type: "GUESTS", refunds: [] });
        expect(publishedTypes(reservationEvents)).toEqual([
            RESERVATION_EVENT_TYPES.CHANGED,
        ]);
    });

    it("refuses guests that exceed a room capacity (RN017)", async () => {
        const { service, reservationRepository } = createChangeService();

        await expect(
            service.changeReservation(CUSTOMER, RESERVATION_ID, {
                guests: [
                    buildGuest({ roomId: ROOM_A }),
                    buildGuest({ roomId: ROOM_A }),
                    buildGuest({ roomId: ROOM_A }),
                    buildGuest({ roomId: ROOM_B }),
                ],
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_GUEST_DATA });
        expect(reservationRepository.replaceGuests).not.toHaveBeenCalled();
    });

    it("refuses rooms of another unit", async () => {
        const { service, reservationRepository } = createChangeService({
            bookingRooms: [
                BOOKING_ROOMS[0],
                {
                    ...BOOKING_ROOMS[1],
                    unit: { ...UNIT, id: OTHER_UNIT_ID },
                },
            ],
        });

        await expect(
            service.changeReservation(
                CUSTOMER,
                RESERVATION_ID,
                buildStayChangeInput(),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_ERROR });
        expect(reservationRepository.applyStayChange).not.toHaveBeenCalled();
    });

    it("answers 404 RESERVATION_NOT_FOUND for another customer's reservation", async () => {
        const { service } = createChangeService();

        await expect(
            service.changeReservation(
                OTHER_CUSTOMER,
                RESERVATION_ID,
                buildGuestChangeInput(),
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.RESERVATION_NOT_FOUND });
    });

    it("locks the unit and checks the commercial limit excluding the reservation itself (RN050)", async () => {
        const { service, overbookingService, reservationRepository } =
            createChangeService();

        await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildStayChangeInput(),
        );

        expect(overbookingService.lockUnit).toHaveBeenCalledWith(UNIT_ID, {
            transaction: true,
        });
        expect(
            overbookingService.assertWithinCommercialLimit,
        ).toHaveBeenCalledWith(
            {
                unitId: UNIT_ID,
                range: {
                    checkIn: new Date("2026-12-12T00:00:00.000Z"),
                    checkOut: new Date("2026-12-14T00:00:00.000Z"),
                },
                roomIds: [ROOM_A, ROOM_B],
                excludeReservationId: RESERVATION_ID,
            },
            { transaction: true },
        );
        const [lockOrder] =
            overbookingService.lockUnit.mock.invocationCallOrder;
        const [reservationLockOrder] =
            reservationRepository.lockForUpdate.mock.invocationCallOrder;
        expect(lockOrder).toBeLessThan(reservationLockOrder);
    });

    it("refuses a stay change over the commercial limit and writes nothing (RN050)", async () => {
        const overbookingService = createOverbookingService();
        overbookingService.assertWithinCommercialLimit.mockRejectedValue(
            new ConflictError(ERROR_CODES.OVERBOOKING_LIMIT_REACHED, "full"),
        );
        const { service, reservationRepository } = createChangeService({
            overbookingService,
        });

        await expect(
            service.changeReservation(
                CUSTOMER,
                RESERVATION_ID,
                buildStayChangeInput(),
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
        });
        expect(
            reservationRepository.cancelRoomsForChange,
        ).not.toHaveBeenCalled();
        expect(reservationRepository.applyStayChange).not.toHaveBeenCalled();
    });

    it("alerts when a stay change makes the unit reach its limit (RN051)", async () => {
        const { service, reservationEvents } = createChangeService({
            overbookingService: createOverbookingService(["2026-12-13"]),
        });

        await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildStayChangeInput(),
        );

        expect(reservationEvents.publish).toHaveBeenCalledWith(
            expect.objectContaining({
                type: RESERVATION_EVENT_TYPES.OVERBOOKING_LIMIT_REACHED,
                unitId: UNIT_ID,
                reservationId: RESERVATION_ID,
                nights: ["2026-12-13"],
            }),
        );
    });

    it("does not touch the commercial limit on a guests-only change", async () => {
        const { service, overbookingService } = createChangeService();

        await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildGuestChangeInput(),
        );

        expect(overbookingService.lockUnit).not.toHaveBeenCalled();
        expect(
            overbookingService.assertWithinCommercialLimit,
        ).not.toHaveBeenCalled();
    });
});

const CHECK_OUT_INSTANT = "2026-12-12T15:00:00.000Z";

function buildOutcomeRoom(id, status = "CONFIRMED") {
    return {
        id,
        status,
        room: {
            unit: {
                id: UNIT_ID,
                checkInTime: UNIT.checkInTime,
                checkOutTime: new Date("1970-01-01T12:00:00.000Z"),
                hotel: ACCESS_HOTEL,
            },
        },
    };
}

function createOutcomeService({
    status = "CONFIRMED",
    rooms = [buildOutcomeRoom(ROOM_ITEM_A), buildOutcomeRoom(ROOM_ITEM_B)],
    now = CHECK_OUT_INSTANT,
    isUpdated = true,
    target,
} = {}) {
    const reservationRepository = {
        lockForUpdate: vi.fn(),
        findForStatusChange: vi.fn().mockResolvedValue(
            target === undefined
                ? {
                      id: RESERVATION_ID,
                      status,
                      checkIn: new Date("2026-12-10T00:00:00.000Z"),
                      checkOut: new Date("2026-12-12T00:00:00.000Z"),
                      rooms,
                  }
                : target,
        ),
        updateRoomsStatus: vi.fn().mockResolvedValue(rooms.length),
        updateStatusIfCurrent: vi.fn().mockResolvedValue(isUpdated),
        findByIdWithHotel: vi.fn().mockResolvedValue(buildStoredDetail()),
    };
    const availabilityCache = createAvailabilityCache();
    const service = createReservationService({
        reservationRepository,
        transactionRunner: {
            run: vi.fn(async (work) => work({ transaction: true })),
        },
        availabilityCache,
        clock: createFakeClock(now).now,
        logger: { error: vi.fn() },
    });
    return { service, reservationRepository, availabilityCache };
}

async function captureAsyncError(run) {
    try {
        await run();
    } catch (error) {
        return error;
    }
    return null;
}

describe("ReservationService.changeReservationAsAdmin", () => {
    const REQUEST_CONTEXT = Object.freeze({
        requestId: "req-1",
        ipAddress: "203.0.113.7",
        userAgent: "Mozilla/5.0",
    });

    it("changes any customer's stay and audits before and after in the same transaction (RF107, RN108)", async () => {
        const { service, reservationRepository, auditLogger } =
            createChangeService();

        const result = await service.changeReservationAsAdmin(
            ADMIN,
            RESERVATION_ID,
            { ...buildStayChangeInput(), reason: "  Pedido ao suporte.  " },
            REQUEST_CONTEXT,
        );

        expect(result.change.type).toBe("STAY");
        expect(reservationRepository.cancelRoomsForChange).toHaveBeenCalledWith(
            expect.objectContaining({ cancelledByUserId: ADMIN.id }),
            { transaction: true },
        );
        expect(reservationRepository.findAuditSnapshot).toHaveBeenCalledTimes(
            2,
        );
        expect(reservationRepository.findAuditSnapshot).toHaveBeenCalledWith(
            RESERVATION_ID,
            { transaction: true },
        );
        expect(auditLogger.recordAdminAction).toHaveBeenCalledWith(
            {
                admin: ADMIN,
                action: "UPDATE",
                entityType: "RESERVATION",
                entityId: RESERVATION_ID,
                beforeData: {
                    status: "CONFIRMED",
                    checkIn: "2026-12-10",
                    checkOut: "2026-12-12",
                    totalAmount: "880.00",
                    roomIds: [ROOM_A, ROOM_B],
                    guestCount: 3,
                },
                afterData: {
                    status: "PENDING_PAYMENT",
                    checkIn: "2026-12-12",
                    checkOut: "2026-12-14",
                    totalAmount: "836.00",
                    roomIds: [ROOM_A, ROOM_B],
                    guestCount: 3,
                },
                reason: "Pedido ao suporte.",
                context: REQUEST_CONTEXT,
            },
            { transaction: true },
        );
    });

    it("audits a guests-only change", async () => {
        const { service, reservationRepository, auditLogger } =
            createChangeService();

        const result = await service.changeReservationAsAdmin(
            ADMIN,
            RESERVATION_ID,
            { ...buildGuestChangeInput(), reason: "Correção de hóspede." },
            REQUEST_CONTEXT,
        );

        expect(result.change).toEqual({ type: "GUESTS", refunds: [] });
        expect(reservationRepository.replaceGuests).toHaveBeenCalled();
        expect(auditLogger.recordAdminAction).toHaveBeenCalledWith(
            expect.objectContaining({
                action: "UPDATE",
                entityType: "RESERVATION",
                reason: "Correção de hóspede.",
            }),
            { transaction: true },
        );
    });

    it.each([undefined, "", "   "])(
        "refuses a missing reason %j before touching the reservation (RN108)",
        async (reason) => {
            const { service, reservationRepository } = createChangeService();

            await expect(
                service.changeReservationAsAdmin(
                    ADMIN,
                    RESERVATION_ID,
                    { ...buildGuestChangeInput(), reason },
                    REQUEST_CONTEXT,
                ),
            ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_ERROR });
            expect(reservationRepository.lockForUpdate).not.toHaveBeenCalled();
        },
    );

    it.each([CUSTOMER, { id: "manager-1", role: "MANAGER" }])(
        "refuses a $role",
        async (user) => {
            const { service, reservationRepository } = createChangeService();

            await expect(
                service.changeReservationAsAdmin(
                    user,
                    RESERVATION_ID,
                    { ...buildGuestChangeInput(), reason: "Motivo." },
                    REQUEST_CONTEXT,
                ),
            ).rejects.toMatchObject({ code: ERROR_CODES.FORBIDDEN });
            expect(reservationRepository.lockForUpdate).not.toHaveBeenCalled();
        },
    );

    it("fails the whole change when the audit cannot be written (RN070)", async () => {
        const auditLogger = {
            recordAdminAction: vi
                .fn()
                .mockRejectedValue(new Error("audit down")),
        };
        const { service, reservationEvents, availabilityCache } =
            createChangeService({ auditLogger });

        await expect(
            service.changeReservationAsAdmin(
                ADMIN,
                RESERVATION_ID,
                { ...buildStayChangeInput(), reason: "Motivo." },
                REQUEST_CONTEXT,
            ),
        ).rejects.toThrow("audit down");
        expect(reservationEvents.publish).not.toHaveBeenCalled();
        expect(availabilityCache.invalidateUnits).not.toHaveBeenCalled();
    });

    it("keeps the customer change deadline of 24 hours (RN041)", async () => {
        const { service, auditLogger } = createChangeService({
            now: hoursBeforeCheckIn(12),
        });

        await expect(
            service.changeReservationAsAdmin(
                ADMIN,
                RESERVATION_ID,
                { ...buildGuestChangeInput(), reason: "Motivo." },
                REQUEST_CONTEXT,
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
        });
        expect(auditLogger.recordAdminAction).not.toHaveBeenCalled();
    });

    it("answers 404 for an unknown reservation", async () => {
        const { service, auditLogger } = createChangeService({ target: null });

        await expect(
            service.changeReservationAsAdmin(
                ADMIN,
                RESERVATION_ID,
                { ...buildGuestChangeInput(), reason: "Motivo." },
                REQUEST_CONTEXT,
            ),
        ).rejects.toMatchObject({ code: ERROR_CODES.RESERVATION_NOT_FOUND });
        expect(auditLogger.recordAdminAction).not.toHaveBeenCalled();
    });

    it("does not audit a change made by the customer", async () => {
        const { service, reservationRepository, auditLogger } =
            createChangeService();

        await service.changeReservation(
            CUSTOMER,
            RESERVATION_ID,
            buildGuestChangeInput(),
        );

        expect(reservationRepository.findAuditSnapshot).not.toHaveBeenCalled();
        expect(auditLogger.recordAdminAction).not.toHaveBeenCalled();
    });
});

describe("ReservationService stay outcomes (no-show, completed)", () => {
    it("completes the reservation and its confirmed rooms inside the transaction", async () => {
        const { service, reservationRepository, availabilityCache } =
            createOutcomeService();

        const result = await service.completeReservation(OWNER, RESERVATION_ID);

        expect(availabilityCache.invalidateUnits).toHaveBeenCalledWith([
            UNIT_ID,
        ]);

        expect(reservationRepository.lockForUpdate).toHaveBeenCalledWith(
            RESERVATION_ID,
            { transaction: true },
        );
        expect(reservationRepository.updateRoomsStatus).toHaveBeenCalledWith(
            RESERVATION_ID,
            "CONFIRMED",
            "COMPLETED",
            { transaction: true },
        );
        expect(
            reservationRepository.updateStatusIfCurrent,
        ).toHaveBeenCalledWith(RESERVATION_ID, "CONFIRMED", "COMPLETED", {
            transaction: true,
        });
        expect(result.reservation.id).toBe(RESERVATION_ID);
    });

    it("marks a no-show from the unit check-in time on, for an additional manager", async () => {
        const { service, reservationRepository } = createOutcomeService({
            now: CHECK_IN_INSTANT,
        });

        await service.markNoShow(ADDITIONAL_MANAGER, RESERVATION_ID);

        expect(reservationRepository.updateRoomsStatus).toHaveBeenCalledWith(
            RESERVATION_ID,
            "CONFIRMED",
            "NO_SHOW",
            { transaction: true },
        );
        expect(
            reservationRepository.updateStatusIfCurrent,
        ).toHaveBeenCalledWith(RESERVATION_ID, "CONFIRMED", "NO_SHOW", {
            transaction: true,
        });
    });

    it("keeps cancelled rooms of a partially cancelled reservation", async () => {
        const { service, reservationRepository } = createOutcomeService({
            status: "PARTIALLY_CANCELLED",
            rooms: [
                buildOutcomeRoom(ROOM_ITEM_A),
                buildOutcomeRoom(ROOM_ITEM_B, "CANCELLED"),
            ],
        });

        await service.completeReservation(OWNER, RESERVATION_ID);

        expect(
            reservationRepository.updateStatusIfCurrent,
        ).toHaveBeenCalledWith(
            RESERVATION_ID,
            "PARTIALLY_CANCELLED",
            "COMPLETED",
            { transaction: true },
        );
    });

    it("refuses a no-show before the check-in time with 409", async () => {
        const { service, reservationRepository } = createOutcomeService({
            now: new Date(new Date(CHECK_IN_INSTANT).getTime() - 1000),
        });

        const error = await captureAsyncError(() =>
            service.markNoShow(OWNER, RESERVATION_ID),
        );

        expect(error).toBeInstanceOf(ConflictError);
        expect(error.code).toBe(ERROR_CODES.INVALID_RESERVATION_STATUS);
        expect(reservationRepository.updateRoomsStatus).not.toHaveBeenCalled();
    });

    it("refuses to complete before the check-out time with 409", async () => {
        const { service } = createOutcomeService({ now: CHECK_IN_INSTANT });

        const error = await captureAsyncError(() =>
            service.completeReservation(OWNER, RESERVATION_ID),
        );

        expect(error.code).toBe(ERROR_CODES.INVALID_RESERVATION_STATUS);
    });

    it.each(["PENDING_PAYMENT", "CANCELLED", "COMPLETED", "NO_SHOW"])(
        "refuses a reservation in %s with 409",
        async (status) => {
            const { service, reservationRepository } = createOutcomeService({
                status,
            });

            const error = await captureAsyncError(() =>
                service.markNoShow(OWNER, RESERVATION_ID),
            );

            expect(error.code).toBe(ERROR_CODES.INVALID_RESERVATION_STATUS);
            expect(
                reservationRepository.updateStatusIfCurrent,
            ).not.toHaveBeenCalled();
        },
    );

    it("refuses when an active room still waits for payment", async () => {
        const { service } = createOutcomeService({
            status: "PARTIALLY_CANCELLED",
            rooms: [
                buildOutcomeRoom(ROOM_ITEM_A, "PENDING_PAYMENT"),
                buildOutcomeRoom(ROOM_ITEM_B, "CANCELLED"),
            ],
        });

        const error = await captureAsyncError(() =>
            service.completeReservation(OWNER, RESERVATION_ID),
        );

        expect(error.code).toBe(ERROR_CODES.INVALID_RESERVATION_STATUS);
    });

    it("answers 409 when the status changed under the conditional update", async () => {
        const { service } = createOutcomeService({ isUpdated: false });

        const error = await captureAsyncError(() =>
            service.completeReservation(OWNER, RESERVATION_ID),
        );

        expect(error.code).toBe(ERROR_CODES.INVALID_RESERVATION_STATUS);
    });

    it.each([
        ["a manager of another hotel", OTHER_MANAGER, undefined],
        ["a missing reservation", OWNER, null],
    ])("answers 404 for %s", async (_label, user, target) => {
        const { service, reservationRepository } = createOutcomeService({
            target,
        });

        const error = await captureAsyncError(() =>
            service.markNoShow(user, RESERVATION_ID),
        );

        expect(error.code).toBe(ERROR_CODES.RESERVATION_NOT_FOUND);
        expect(reservationRepository.updateRoomsStatus).not.toHaveBeenCalled();
    });
});

describe("toPublicReservation", () => {
    function buildRecord(grossAmount) {
        return {
            id: "reservation-1",
            code: "ABCD2345",
            status: "PENDING_PAYMENT",
            checkIn: new Date("2026-12-10T00:00:00.000Z"),
            checkOut: new Date("2026-12-12T00:00:00.000Z"),
            holdExpiresAt: new Date(NOW),
            subtotalAmount: new Decimal(grossAmount),
            discountAmount: new Decimal("0"),
            grossAmount: new Decimal(grossAmount),
            serviceFee: new Decimal("150.00"),
            platformCommission: new Decimal("150.00"),
            totalAmount: new Decimal(grossAmount).plus("150.00"),
            rooms: [],
            createdAt: new Date(NOW),
        };
    }

    it.each([
        ["1500.00", 1],
        ["1500.01", 12],
    ])(
        "informs the credit card installments for a gross of %s",
        (grossAmount, expected) => {
            expect(
                toPublicReservation(buildRecord(grossAmount)).maxInstallments,
            ).toBe(expected);
        },
    );
});
