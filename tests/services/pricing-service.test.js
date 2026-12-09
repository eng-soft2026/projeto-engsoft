import { describe, expect, it, vi } from "vitest";
import { Decimal } from "../../src/generated/prisma/internal/prismaNamespace.ts";
import { PRICE_SOURCES } from "../../src/constants/pricing.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { createPricingService } from "../../src/services/pricing-service.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const ROOM_A = "11111111-1111-4111-8111-111111111111";
const ROOM_B = "22222222-2222-4222-8222-222222222222";
const UNIT_ID = "33333333-3333-4333-8333-333333333333";
const ROOM_TYPE_A = "44444444-4444-4444-8444-444444444444";
const ROOM_TYPE_B = "55555555-5555-4555-8555-555555555555";
const HOTEL_ID = "66666666-6666-4666-8666-666666666666";
const PROMOTION_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PROMOTION_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TRANSACTION_CLIENT = { name: "transaction" };
const NOW = new Date("2026-12-01T15:00:00.000Z");

const STORED_ROOM_A = {
    id: ROOM_A,
    unitId: UNIT_ID,
    roomTypeId: ROOM_TYPE_A,
    unit: { hotelId: HOTEL_ID },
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
    unitId: UNIT_ID,
    roomTypeId: ROOM_TYPE_B,
    unit: { hotelId: HOTEL_ID },
    roomType: { defaultPrice: new Decimal("150.50") },
    priceHistory: [],
    pricePeriods: [],
};

function buildPromotion(overrides = {}) {
    return {
        id: PROMOTION_A,
        name: "Semana do mar",
        discountType: "PERCENTAGE",
        discountValue: new Decimal("10.00"),
        validFrom: new Date("2026-11-01T00:00:00.000Z"),
        validUntil: new Date("2026-12-31T00:00:00.000Z"),
        stayFrom: new Date("2026-12-01T00:00:00.000Z"),
        stayUntil: new Date("2026-12-31T00:00:00.000Z"),
        minimumNights: 1,
        minimumSubtotalAmount: null,
        usageLimit: null,
        usageCount: 0,
        isActive: true,
        targets: {
            hotelIds: [HOTEL_ID],
            unitIds: [],
            roomTypeIds: [],
            roomIds: [],
        },
        ...overrides,
    };
}

function createService({
    rooms = [STORED_ROOM_A, STORED_ROOM_B],
    promotions = [],
    ...deps
} = {}) {
    const pricingRepository = {
        findRoomsForPricing: vi.fn().mockResolvedValue(rooms),
    };
    const promotionRepository = {
        listApplicable: vi.fn().mockResolvedValue(promotions),
    };
    const service = createPricingService({
        pricingRepository,
        promotionRepository,
        clock: createFakeClock(NOW).now,
        ...deps,
    });
    return { service, pricingRepository, promotionRepository };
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
                discountAmount: "0.00",
            },
            {
                stayDate: "2026-12-11",
                appliedPrice: "400.00",
                priceSource: PRICE_SOURCES.PERIOD,
                discountAmount: "0.00",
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

    it("loads the promotions of the rooms targets for today and the stay inside the given client", async () => {
        const { service, promotionRepository } = createService();

        await service.quoteStay(
            { roomIds: [ROOM_A, ROOM_B], ...STAY },
            TRANSACTION_CLIENT,
        );

        expect(promotionRepository.listApplicable).toHaveBeenCalledWith(
            {
                targetIds: {
                    hotelIds: [HOTEL_ID],
                    unitIds: [UNIT_ID],
                    roomTypeIds: [ROOM_TYPE_A, ROOM_TYPE_B],
                    roomIds: [ROOM_A, ROOM_B],
                },
                today: new Date("2026-12-01T00:00:00.000Z"),
                firstNight: new Date("2026-12-10T00:00:00.000Z"),
                lastNight: new Date("2026-12-11T00:00:00.000Z"),
            },
            TRANSACTION_CLIENT,
        );
    });

    it("applies the best promotion per room before fee and commission and keeps the totals as sums", async () => {
        const { service } = createService({
            promotions: [
                buildPromotion(),
                buildPromotion({
                    id: PROMOTION_B,
                    name: "Luxo fixo",
                    discountType: "FIXED_AMOUNT",
                    discountValue: new Decimal("20.00"),
                    targets: {
                        hotelIds: [],
                        unitIds: [],
                        roomTypeIds: [ROOM_TYPE_A],
                        roomIds: [],
                    },
                }),
            ],
        });

        const quote = await service.quoteStay({
            roomIds: [ROOM_A, ROOM_B],
            ...STAY,
        });

        expect(quote.rooms[0]).toMatchObject({
            promotion: {
                id: PROMOTION_A,
                name: "Semana do mar",
                discountType: "PERCENTAGE",
                discountValue: "10.00",
            },
            subtotalAmount: "650.00",
            discountAmount: "65.00",
            grossAmount: "585.00",
            serviceFee: "58.50",
            platformCommission: "58.50",
            totalPrice: "643.50",
        });
        expect(
            quote.rooms[0].nights.map((night) => night.discountAmount),
        ).toEqual(["25.00", "40.00"]);
        expect(quote.rooms[1]).toMatchObject({
            promotion: { id: PROMOTION_A },
            subtotalAmount: "301.00",
            discountAmount: "30.10",
            grossAmount: "270.90",
            serviceFee: "27.09",
            totalPrice: "297.99",
        });
        expect(quote.totals).toEqual({
            subtotalAmount: "951.00",
            discountAmount: "95.10",
            grossAmount: "855.90",
            serviceFee: "85.59",
            platformCommission: "85.59",
            totalAmount: "941.49",
        });
    });

    it("prices without promotion when none is eligible", async () => {
        const { service } = createService({
            promotions: [buildPromotion({ isActive: false })],
        });

        const quote = await service.quoteStay({
            roomIds: [ROOM_B],
            ...STAY,
        });

        expect(quote.rooms[0]).toMatchObject({
            promotion: null,
            discountAmount: "0.00",
            grossAmount: "301.00",
        });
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
