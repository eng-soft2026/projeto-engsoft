import { describe, expect, it } from "vitest";
import { PRICE_SOURCES } from "../../../src/constants/pricing.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import {
    applyNoPromotion,
    calculateReservationTotals,
    calculateRoomQuote,
    calculateUndiscountedTotal,
    listStayDates,
    resolveBasePrice,
    resolveNightPrice,
} from "../../../src/modules/pricing/price-calculation.js";

const ROOM_ID = "11111111-1111-4111-8111-111111111111";

function buildRoom(overrides = {}) {
    return {
        roomId: ROOM_ID,
        roomPrice: null,
        roomTypePrice: "200.00",
        periods: [],
        ...overrides,
    };
}

describe("listStayDates", () => {
    it("lists every night from check-in up to the day before check-out", () => {
        expect(listStayDates("2026-12-30", "2027-01-02")).toEqual([
            "2026-12-30",
            "2026-12-31",
            "2027-01-01",
        ]);
    });

    it("crosses the end of February in a leap year", () => {
        expect(listStayDates("2028-02-28", "2028-03-01")).toEqual([
            "2028-02-28",
            "2028-02-29",
        ]);
    });

    it.each([
        ["2026-12-10", "2026-12-10"],
        ["2026-12-11", "2026-12-10"],
    ])("refuses check-in %s with check-out %s", (checkIn, checkOut) => {
        expect(() => listStayDates(checkIn, checkOut)).toThrow(
            expect.objectContaining({
                code: ERROR_CODES.INVALID_BOOKING_PERIOD,
            }),
        );
    });
});

describe("resolveNightPrice (period > room > type)", () => {
    const period = {
        startDate: "2026-12-24",
        endDate: "2026-12-26",
        price: "500.00",
    };

    it.each([
        [
            "period wins over room and type",
            "2026-12-25",
            { roomPrice: "300.00", periods: [period] },
            "500.00",
            PRICE_SOURCES.PERIOD,
        ],
        [
            "period start date is inclusive",
            "2026-12-24",
            { periods: [period] },
            "500.00",
            PRICE_SOURCES.PERIOD,
        ],
        [
            "period end date is inclusive",
            "2026-12-26",
            { periods: [period] },
            "500.00",
            PRICE_SOURCES.PERIOD,
        ],
        [
            "room price outside the period",
            "2026-12-27",
            { roomPrice: "300.00", periods: [period] },
            "300.00",
            PRICE_SOURCES.ROOM,
        ],
        [
            "type price without room price or period",
            "2026-12-23",
            { periods: [period] },
            "200.00",
            PRICE_SOURCES.ROOM_TYPE,
        ],
    ])("%s", (name, date, overrides, price, source) => {
        const resolved = resolveNightPrice(date, buildRoom(overrides));

        expect(resolved.price.toFixed(2)).toBe(price);
        expect(resolved.source).toBe(source);
    });

    it("falls back to the type price without periods or room price fields", () => {
        const resolved = resolveNightPrice("2026-12-10", {
            roomTypePrice: "180.00",
        });

        expect(resolved.price.toFixed(2)).toBe("180.00");
        expect(resolved.source).toBe(PRICE_SOURCES.ROOM_TYPE);
    });

    it("uses the type price as base when the room has no own price", () => {
        expect(resolveBasePrice(buildRoom()).source).toBe(
            PRICE_SOURCES.ROOM_TYPE,
        );
        expect(
            resolveBasePrice(buildRoom({ roomPrice: "250.00" })).source,
        ).toBe(PRICE_SOURCES.ROOM);
    });
});

describe("calculateRoomQuote", () => {
    it("prices each night when a period covers part of the stay", () => {
        const room = buildRoom({
            roomPrice: "300.00",
            periods: [
                {
                    startDate: "2026-12-11",
                    endDate: "2026-12-11",
                    price: "450.00",
                },
            ],
        });

        const quote = calculateRoomQuote(
            room,
            listStayDates("2026-12-10", "2026-12-13"),
        );

        expect(quote.nights).toEqual([
            {
                stayDate: "2026-12-10",
                appliedPrice: "300.00",
                priceSource: PRICE_SOURCES.ROOM,
                discountAmount: "0.00",
            },
            {
                stayDate: "2026-12-11",
                appliedPrice: "450.00",
                priceSource: PRICE_SOURCES.PERIOD,
                discountAmount: "0.00",
            },
            {
                stayDate: "2026-12-12",
                appliedPrice: "300.00",
                priceSource: PRICE_SOURCES.ROOM,
                discountAmount: "0.00",
            },
        ]);
        expect(quote).toMatchObject({
            roomId: ROOM_ID,
            basePrice: "300.00",
            promotion: null,
            subtotalAmount: "1050.00",
            discountAmount: "0.00",
            grossAmount: "1050.00",
            serviceFee: "105.00",
            platformCommission: "105.00",
            totalPrice: "1155.00",
        });
    });

    it.each([
        ["0.09", "0.00", "0.09"],
        ["123.45", "12.34", "135.79"],
        ["99.99", "9.99", "109.98"],
        ["0.01", "0.00", "0.01"],
    ])(
        "rounds fee and commission down for a gross of %s",
        (price, fee, total) => {
            const quote = calculateRoomQuote(
                buildRoom({ roomTypePrice: price }),
                ["2026-12-10"],
            );

            expect(quote.serviceFee).toBe(fee);
            expect(quote.platformCommission).toBe(fee);
            expect(quote.totalPrice).toBe(total);
        },
    );

    it("returns every amount as a string with 2 places", () => {
        const quote = calculateRoomQuote(buildRoom({ roomTypePrice: "80" }), [
            "2026-12-10",
        ]);

        for (const field of [
            "basePrice",
            "subtotalAmount",
            "discountAmount",
            "grossAmount",
            "serviceFee",
            "platformCommission",
            "totalPrice",
        ]) {
            expect(quote[field]).toMatch(/^\d+\.\d{2}$/);
        }
        expect(quote.nights[0].appliedPrice).toBe("80.00");
    });

    it("applies the promotion on the item subtotal before fee and commission", () => {
        const applyPromotion = ({ subtotalAmount }) => ({
            promotion: { id: "promo-1" },
            discountAmount: subtotalAmount.times("0.15"),
        });

        const quote = calculateRoomQuote(
            buildRoom({ roomTypePrice: "333.33" }),
            ["2026-12-10"],
            applyPromotion,
        );

        expect(quote).toMatchObject({
            promotion: { id: "promo-1" },
            subtotalAmount: "333.33",
            discountAmount: "49.99",
            grossAmount: "283.34",
            serviceFee: "28.33",
            platformCommission: "28.33",
            totalPrice: "311.67",
        });
    });

    it.each([
        ["-10", "0.00", "100.00"],
        ["150", "100.00", "0.00"],
    ])(
        "keeps a discount of %s between zero and the subtotal",
        (discount, applied, gross) => {
            const quote = calculateRoomQuote(
                buildRoom({ roomTypePrice: "100.00" }),
                ["2026-12-10"],
                () => ({ promotion: null, discountAmount: discount }),
            );

            expect(quote.discountAmount).toBe(applied);
            expect(quote.grossAmount).toBe(gross);
        },
    );

    it("treats a promotion without discount amount as no discount", () => {
        const quote = calculateRoomQuote(
            buildRoom({ roomTypePrice: "100.00" }),
            ["2026-12-10"],
            () => ({ promotion: null }),
        );

        expect(quote.discountAmount).toBe("0.00");
        expect(quote.grossAmount).toBe("100.00");
    });

    it("passes the room and its night prices to the promotion and keeps the night discounts", () => {
        const room = buildRoom({ roomTypePrice: "100.00" });
        const applyPromotion = ({ room: pricedRoom, nights }) => ({
            promotion: { id: pricedRoom.roomId },
            discountAmount: "15.00",
            nightDiscounts: nights.map((night, index) =>
                night.price.times(index === 0 ? "0.10" : "0.05"),
            ),
        });

        const quote = calculateRoomQuote(
            room,
            ["2026-12-10", "2026-12-11"],
            applyPromotion,
        );

        expect(quote.promotion).toEqual({ id: ROOM_ID });
        expect(quote.nights.map((night) => night.discountAmount)).toEqual([
            "10.00",
            "5.00",
        ]);
        expect(quote.discountAmount).toBe("15.00");
    });

    it("has no promotion by default", () => {
        expect(applyNoPromotion()).toMatchObject({ promotion: null });
    });
});

describe("calculateReservationTotals", () => {
    it("sums the items of rooms with different types", () => {
        const stayDates = listStayDates("2026-12-10", "2026-12-12");
        const items = [
            calculateRoomQuote(
                buildRoom({ roomTypePrice: "123.45" }),
                stayDates,
            ),
            calculateRoomQuote(
                buildRoom({
                    roomId: "22222222-2222-4222-8222-222222222222",
                    roomTypePrice: "99.99",
                }),
                stayDates,
            ),
        ];

        expect(calculateReservationTotals(items)).toEqual({
            subtotalAmount: "446.88",
            discountAmount: "0.00",
            grossAmount: "446.88",
            serviceFee: "44.68",
            platformCommission: "44.68",
            totalAmount: "491.56",
        });
    });

    it("returns zeros for no items", () => {
        expect(calculateReservationTotals([]).totalAmount).toBe("0.00");
    });
});

describe("calculateUndiscountedTotal", () => {
    it("adds the service fee to the subtotal without the discount", () => {
        expect(calculateUndiscountedTotal("446.88")).toBe("491.56");
    });

    it("matches the total of the same quote without a promotion", () => {
        const stayDates = listStayDates("2026-12-10", "2026-12-12");
        const quote = calculateRoomQuote(
            buildRoom({ roomTypePrice: "123.45" }),
            stayDates,
            () => ({ promotion: null, discountAmount: "20.00" }),
        );
        const withoutPromotion = calculateRoomQuote(
            buildRoom({ roomTypePrice: "123.45" }),
            stayDates,
        );

        expect(calculateUndiscountedTotal(quote.subtotalAmount)).toBe(
            withoutPromotion.totalPrice,
        );
    });
});
