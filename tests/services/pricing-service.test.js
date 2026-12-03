import { describe, expect, it, vi } from "vitest";
import { Decimal } from "../../src/generated/prisma/internal/prismaNamespace.ts";
import { PRICE_SOURCES } from "../../src/constants/pricing.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { createPricingService } from "../../src/services/pricing-service.js";

const ROOM_A = "11111111-1111-4111-8111-111111111111";
const ROOM_B = "22222222-2222-4222-8222-222222222222";
const TRANSACTION_CLIENT = { name: "transaction" };

const STORED_ROOM_A = {
    id: ROOM_A,
    roomType: { defaultPrice: new Decimal("200.00") },
    priceHistory: [{ price: new Decimal("250.00") }],
    pricePeriods: [
        {
            startDate: new Date("2026-12-11T00:00:00.000Z"),
            endDate: new Date("2026-12-31T00:00:00.000Z"),
            price: new Decimal("400.00"),
        },
    ],
};

const STORED_ROOM_B = {
    id: ROOM_B,
    roomType: { defaultPrice: new Decimal("150.50") },
    priceHistory: [],
    pricePeriods: [],
};

function createService({
    rooms = [STORED_ROOM_A, STORED_ROOM_B],
    ...deps
} = {}) {
    const pricingRepository = {
        findRoomsForPricing: vi.fn().mockResolvedValue(rooms),
    };
    const service = createPricingService({ pricingRepository, ...deps });
    return { service, pricingRepository };
}

const STAY = { checkIn: "2026-12-10", checkOut: "2026-12-12" };

describe("PricingService.quoteStay", () => {
    it("loads the rooms once for the stay inside the given client", async () => {
        const { service, pricingRepository } = createService();

        await service.quoteStay(
            { roomIds: [ROOM_B, ROOM_A, ROOM_B], ...STAY },
            TRANSACTION_CLIENT,
        );

        expect(pricingRepository.findRoomsForPricing).toHaveBeenCalledTimes(1);
        expect(pricingRepository.findRoomsForPricing).toHaveBeenCalledWith(
            [ROOM_B, ROOM_A],
            {
                checkIn: new Date("2026-12-10T00:00:00.000Z"),
                checkOut: new Date("2026-12-12T00:00:00.000Z"),
            },
            TRANSACTION_CLIENT,
        );
    });

    it("returns the night snapshot per room in request order and the totals", async () => {
        const { service } = createService();

        const quote = await service.quoteStay({
            roomIds: [ROOM_B, ROOM_A],
            ...STAY,
        });

        expect(quote).toMatchObject({
            checkIn: "2026-12-10",
            checkOut: "2026-12-12",
            nightCount: 2,
        });
        expect(quote.rooms.map((room) => room.roomId)).toEqual([
            ROOM_B,
            ROOM_A,
        ]);
        expect(quote.rooms[1].nights).toEqual([
            {
                stayDate: "2026-12-10",
                appliedPrice: "250.00",
                priceSource: PRICE_SOURCES.ROOM,
            },
            {
                stayDate: "2026-12-11",
                appliedPrice: "400.00",
                priceSource: PRICE_SOURCES.PERIOD,
            },
        ]);
        expect(quote.rooms[0]).toMatchObject({
            basePrice: "150.50",
            subtotalAmount: "301.00",
            serviceFee: "30.10",
            totalPrice: "331.10",
        });
        expect(quote.totals).toEqual({
            subtotalAmount: "951.00",
            discountAmount: "0.00",
            grossAmount: "951.00",
            serviceFee: "95.10",
            platformCommission: "95.10",
            totalAmount: "1046.10",
        });
    });

    it("passes the injected promotion to each room", async () => {
        const applyPromotion = vi.fn(() => ({
            promotion: null,
            discountAmount: "10.00",
        }));
        const { service } = createService({ applyPromotion });

        const quote = await service.quoteStay({
            roomIds: [ROOM_A, ROOM_B],
            ...STAY,
        });

        expect(applyPromotion).toHaveBeenCalledTimes(2);
        expect(applyPromotion).toHaveBeenCalledWith(
            expect.objectContaining({
                roomId: ROOM_A,
                stayDates: ["2026-12-10", "2026-12-11"],
            }),
        );
        expect(quote.totals.discountAmount).toBe("20.00");
    });

    it("refuses a room that does not exist", async () => {
        const { service } = createService({ rooms: [STORED_ROOM_A] });

        await expect(
            service.quoteStay({ roomIds: [ROOM_A, ROOM_B], ...STAY }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_FOUND });
    });

    it("refuses an empty stay before reading the database", async () => {
        const { service, pricingRepository } = createService();

        await expect(
            service.quoteStay({
                roomIds: [ROOM_A],
                checkIn: "2026-12-10",
                checkOut: "2026-12-10",
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_BOOKING_PERIOD });
        expect(pricingRepository.findRoomsForPricing).not.toHaveBeenCalled();
    });
});
