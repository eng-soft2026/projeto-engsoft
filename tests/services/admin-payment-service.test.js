import { describe, expect, it, vi } from "vitest";
import { ForbiddenError } from "../../src/lib/errors.js";
import { createAdminPaymentService } from "../../src/services/admin-payment-service.js";

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const CREATED_AT = new Date("2026-12-01T12:00:00.000Z");
const UPDATED_AT = new Date("2026-12-01T12:05:00.000Z");

function buildPaymentRecord(overrides = {}) {
    return {
        id: "payment-1",
        reservationId: "reservation-1",
        method: "CREDIT_CARD",
        status: "PAID",
        amount: "1320.5",
        installments: 2,
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
        reservation: {
            id: "reservation-1",
            code: "ABCD2345",
            status: "CONFIRMED",
        },
        _count: { refunds: 1 },
        ...overrides,
    };
}

function buildRefundRecord(overrides = {}) {
    return {
        id: "refund-1",
        paymentId: "payment-1",
        reservationRoomId: "reservation-room-1",
        amount: "660",
        status: "FAILED",
        createdAt: CREATED_AT,
        updatedAt: UPDATED_AT,
        payment: { method: "PIX" },
        reservationRoom: {
            roomNumberSnapshot: "101",
            unitNameSnapshot: "Unidade Centro",
            reservation: { id: "reservation-1", code: "ABCD2345" },
            room: {
                unit: { hotel: { id: "hotel-1", name: "Pousada Serra Azul" } },
            },
        },
        ...overrides,
    };
}

function createRepository(records, total) {
    return {
        listForAdmin: vi.fn().mockResolvedValue(records),
        countForAdmin: vi.fn().mockResolvedValue(total),
    };
}

describe("AdminPaymentService", () => {
    it("lists payments with amounts as decimal strings", async () => {
        const paymentRepository = createRepository([buildPaymentRecord()], 41);
        const service = createAdminPaymentService({ paymentRepository });

        const result = await service.listPayments(ADMIN, {
            status: "PAID",
            page: 3,
            pageSize: 20,
        });

        expect(paymentRepository.listForAdmin).toHaveBeenCalledWith(
            { status: "PAID" },
            { skip: 40, take: 20 },
        );
        expect(paymentRepository.countForAdmin).toHaveBeenCalledWith({
            status: "PAID",
        });
        expect(result).toEqual({
            items: [
                {
                    id: "payment-1",
                    method: "CREDIT_CARD",
                    status: "PAID",
                    amount: "1320.50",
                    installments: 2,
                    refundCount: 1,
                    reservation: {
                        id: "reservation-1",
                        code: "ABCD2345",
                        status: "CONFIRMED",
                    },
                    createdAt: CREATED_AT.toISOString(),
                    updatedAt: UPDATED_AT.toISOString(),
                },
            ],
            page: 3,
            pageSize: 20,
            total: 41,
        });
    });

    it("lists refunds with the room, hotel and reservation", async () => {
        const refundRepository = createRepository([buildRefundRecord()], 1);
        const service = createAdminPaymentService({ refundRepository });

        const result = await service.listRefunds(ADMIN, { status: "FAILED" });

        expect(refundRepository.listForAdmin).toHaveBeenCalledWith(
            { status: "FAILED" },
            { skip: 0, take: 20 },
        );
        expect(result.items).toEqual([
            {
                id: "refund-1",
                paymentId: "payment-1",
                paymentMethod: "PIX",
                reservationRoomId: "reservation-room-1",
                amount: "660.00",
                status: "FAILED",
                roomNumber: "101",
                unitName: "Unidade Centro",
                hotel: { id: "hotel-1", name: "Pousada Serra Azul" },
                reservation: { id: "reservation-1", code: "ABCD2345" },
                createdAt: CREATED_AT.toISOString(),
                updatedAt: UPDATED_AT.toISOString(),
            },
        ]);
    });

    it("lists every status when none is given", async () => {
        const paymentRepository = createRepository([], 0);
        const service = createAdminPaymentService({ paymentRepository });

        const result = await service.listPayments(ADMIN);

        expect(paymentRepository.countForAdmin).toHaveBeenCalledWith({
            status: undefined,
        });
        expect(result).toEqual({ items: [], page: 1, pageSize: 20, total: 0 });
    });

    it("refuses a user who is not an admin", () => {
        const paymentRepository = createRepository([], 0);
        const refundRepository = createRepository([], 0);
        const service = createAdminPaymentService({
            paymentRepository,
            refundRepository,
        });

        expect(() => service.listPayments(MANAGER)).toThrow(ForbiddenError);
        expect(() => service.listRefunds(MANAGER)).toThrow(ForbiddenError);
        expect(paymentRepository.listForAdmin).not.toHaveBeenCalled();
        expect(refundRepository.listForAdmin).not.toHaveBeenCalled();
    });
});
