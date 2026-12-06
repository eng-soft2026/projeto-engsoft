import { describe, expect, it, vi } from "vitest";
import { Decimal } from "../../src/generated/prisma/internal/prismaNamespace.ts";
import { ConflictError, ERROR_CODES } from "../../src/lib/errors.js";
import { RESERVATION_EVENT_TYPES } from "../../src/modules/reservations/reservation-events.js";
import { createPricingService } from "../../src/services/pricing-service.js";
import { createReservationService } from "../../src/services/reservation-service.js";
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

const PRICING_ROOMS = [
    {
        id: ROOM_A,
        roomType: { defaultPrice: new Decimal("200.00") },
        priceHistory: [],
        pricePeriods: [],
    },
    {
        id: ROOM_B,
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

function createService(overrides = {}) {
    const clock = createFakeClock(NOW);
    const reservationRepository = createMemoryReservationRepository();
    const deps = {
        reservationRepository,
        reservationHoldService: {
            getActiveHold: vi.fn().mockResolvedValue(HOLD),
        },
        availabilityService: { assertRoomsAvailable: vi.fn() },
        pricingService: createPricingService({
            pricingRepository: {
                findRoomsForPricing: vi.fn().mockResolvedValue(PRICING_ROOMS),
            },
        }),
        transactionRunner: createTransactionRunner(reservationRepository),
        reservationEvents: { publish: vi.fn() },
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
        const { service, availabilityService, reservationRepository } =
            createService();

        const { reservation, isCreated } = await service.createReservation(
            CUSTOMER,
            buildInput(),
        );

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
});
