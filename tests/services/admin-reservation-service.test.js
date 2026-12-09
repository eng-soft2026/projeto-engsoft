import { describe, expect, it, vi } from "vitest";
import { ForbiddenError, NotFoundError } from "../../src/lib/errors.js";
import { createAdminReservationService } from "../../src/services/admin-reservation-service.js";

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const RESERVATION_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const CREATED_AT = new Date("2026-12-01T12:00:00.000Z");
const UPDATED_AT = new Date("2026-12-01T12:05:00.000Z");
const OWNER = Object.freeze({
    id: "customer-1",
    name: "Bruno Lima",
    email: "bruno@example.com",
});

function buildSummaryRecord() {
    return {
        id: RESERVATION_ID,
        code: "ABCD2345",
        status: "CONFIRMED",
        checkIn: new Date("2026-12-10T00:00:00.000Z"),
        checkOut: new Date("2026-12-12T00:00:00.000Z"),
        holdExpiresAt: null,
        totalAmount: "1320",
        createdAt: CREATED_AT,
        _count: { rooms: 2 },
        rooms: [
            {
                room: {
                    unit: {
                        id: "unit-1",
                        name: "Unidade Centro",
                        hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
                    },
                },
            },
        ],
        user: OWNER,
    };
}

function buildPaymentRecord() {
    return {
        id: "payment-1",
        reservationId: RESERVATION_ID,
        method: "PIX",
        status: "PAID",
        amount: "1320",
        installments: 1,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
        refunds: [
            {
                id: "refund-1",
                reservationRoomId: "reservation-room-1",
                amount: "660",
                status: "COMPLETED",
                createdAt: CREATED_AT,
                updatedAt: UPDATED_AT,
                reservationRoom: { roomNumberSnapshot: "101" },
            },
        ],
    };
}

function createService(overrides = {}) {
    const reservationRepository = {
        listForAdmin: vi.fn().mockResolvedValue([buildSummaryRecord()]),
        countForAdmin: vi.fn().mockResolvedValue(1),
        findCustomer: vi.fn().mockResolvedValue({ user: OWNER }),
        ...overrides.reservationRepository,
    };
    const paymentRepository = {
        listByReservationForAdmin: vi
            .fn()
            .mockResolvedValue([buildPaymentRecord()]),
        ...overrides.paymentRepository,
    };
    const reservationService = {
        getReservation: vi
            .fn()
            .mockResolvedValue({ id: RESERVATION_ID, code: "ABCD2345" }),
        ...overrides.reservationService,
    };
    return {
        service: createAdminReservationService({
            reservationRepository,
            paymentRepository,
            reservationService,
        }),
        reservationRepository,
        paymentRepository,
        reservationService,
    };
}

describe("AdminReservationService.listReservations", () => {
    it("lists every reservation with its customer and paginates", async () => {
        const { service, reservationRepository } = createService();

        const result = await service.listReservations(ADMIN, {
            status: "CONFIRMED",
            code: "ABCD",
            page: 2,
            pageSize: 10,
        });

        expect(reservationRepository.listForAdmin).toHaveBeenCalledWith(
            { status: "CONFIRMED", code: "ABCD" },
            { skip: 10, take: 10 },
        );
        expect(reservationRepository.countForAdmin).toHaveBeenCalledWith({
            status: "CONFIRMED",
            code: "ABCD",
        });
        expect(result).toEqual({
            items: [
                {
                    id: RESERVATION_ID,
                    code: "ABCD2345",
                    status: "CONFIRMED",
                    checkIn: "2026-12-10",
                    checkOut: "2026-12-12",
                    holdExpiresAt: null,
                    totalAmount: "1320.00",
                    roomCount: 2,
                    unit: { id: "unit-1", name: "Unidade Centro" },
                    hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
                    createdAt: CREATED_AT.toISOString(),
                    customer: OWNER,
                },
            ],
            page: 2,
            pageSize: 10,
            total: 1,
        });
    });

    it("refuses a user who is not an admin", async () => {
        const { service, reservationRepository } = createService();

        await expect(service.listReservations(CUSTOMER)).rejects.toThrow(
            ForbiddenError,
        );
        expect(reservationRepository.listForAdmin).not.toHaveBeenCalled();
    });
});

describe("AdminReservationService.getReservation", () => {
    it("returns the detail, the customer and the payments with refunds", async () => {
        const { service, reservationService, paymentRepository } =
            createService();

        const result = await service.getReservation(ADMIN, RESERVATION_ID);

        expect(reservationService.getReservation).toHaveBeenCalledWith(
            ADMIN,
            RESERVATION_ID,
        );
        expect(
            paymentRepository.listByReservationForAdmin,
        ).toHaveBeenCalledWith(RESERVATION_ID);
        expect(result).toEqual({
            reservation: { id: RESERVATION_ID, code: "ABCD2345" },
            customer: OWNER,
            payments: [
                {
                    id: "payment-1",
                    method: "PIX",
                    status: "PAID",
                    amount: "1320.00",
                    installments: 1,
                    createdAt: CREATED_AT.toISOString(),
                    updatedAt: UPDATED_AT.toISOString(),
                    refunds: [
                        {
                            id: "refund-1",
                            reservationRoomId: "reservation-room-1",
                            roomNumber: "101",
                            amount: "660.00",
                            status: "COMPLETED",
                            createdAt: CREATED_AT.toISOString(),
                            updatedAt: UPDATED_AT.toISOString(),
                        },
                    ],
                },
            ],
        });
    });

    it("propagates the 404 of a missing reservation", async () => {
        const error = new NotFoundError(
            "RESERVATION_NOT_FOUND",
            "Reserva não encontrada.",
        );
        const { service, paymentRepository } = createService({
            reservationService: {
                getReservation: vi.fn().mockRejectedValue(error),
            },
        });

        await expect(
            service.getReservation(ADMIN, RESERVATION_ID),
        ).rejects.toBe(error);
        expect(
            paymentRepository.listByReservationForAdmin,
        ).not.toHaveBeenCalled();
    });

    it("refuses a user who is not an admin", async () => {
        const { service, reservationService } = createService();

        await expect(
            service.getReservation(CUSTOMER, RESERVATION_ID),
        ).rejects.toThrow(ForbiddenError);
        expect(reservationService.getReservation).not.toHaveBeenCalled();
    });
});
