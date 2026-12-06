import { describe, expect, it } from "vitest";
import { PRICE_SOURCES } from "../../../src/constants/pricing.js";
import {
    calculateReservationTotals,
    calculateRoomQuote,
    listStayDates,
} from "../../../src/modules/pricing/price-calculation.js";
import { createRoomPricePeriodSchema } from "../../../src/schemas/room-price-period-schemas.js";
import { createRoomSchema } from "../../../src/schemas/room-schemas.js";
import { priceSchema } from "../../../src/schemas/room-type-schemas.js";

const ROOM_A = "11111111-1111-4111-8111-111111111111";
const ROOM_B = "22222222-2222-4222-8222-222222222222";
const ROOM_C = "33333333-3333-4333-8333-333333333333";

function buildRoom(overrides = {}) {
    return {
        roomId: ROOM_A,
        roomPrice: null,
        roomTypePrice: "200.00",
        periods: [],
        ...overrides,
    };
}

function toCents(amount) {
    const [integer, fraction = ""] = amount.split(".");
    return BigInt(integer) * 100n + BigInt(fraction.padEnd(2, "0"));
}

function fromCents(cents) {
    const fraction = String(cents % 100n).padStart(2, "0");
    return `${cents / 100n}.${fraction}`;
}

function sumCents(amounts) {
    return amounts.reduce((total, amount) => total + toCents(amount), 0n);
}

function createSeededRandom(seed) {
    let state = seed;
    return (max) => {
        state = (state * 1103515245 + 12345) % 2147483648;
        return state % max;
    };
}

function randomPrice(random) {
    return fromCents(BigInt(1 + random(99999)));
}

describe("pricing matrix: price priority per night (period > room > type)", () => {
    const stayDates = listStayDates("2026-12-23", "2026-12-28");
    const period = {
        startDate: "2026-12-24",
        endDate: "2026-12-25",
        price: "500.00",
    };

    it.each([
        [
            "type price only",
            { periods: [] },
            ["200.00", "200.00", "200.00", "200.00", "200.00"],
            "1000.00",
        ],
        [
            "room price over type price",
            { roomPrice: "300.00" },
            ["300.00", "300.00", "300.00", "300.00", "300.00"],
            "1500.00",
        ],
        [
            "partial period over type price",
            { periods: [period] },
            ["200.00", "500.00", "500.00", "200.00", "200.00"],
            "1600.00",
        ],
        [
            "partial period over room price",
            { roomPrice: "300.00", periods: [period] },
            ["300.00", "500.00", "500.00", "300.00", "300.00"],
            "1900.00",
        ],
        [
            "two periods covering the whole stay",
            {
                roomPrice: "300.00",
                periods: [
                    { ...period, startDate: "2026-12-20" },
                    {
                        startDate: "2026-12-26",
                        endDate: "2026-12-31",
                        price: "450.00",
                    },
                ],
            },
            ["500.00", "500.00", "500.00", "450.00", "450.00"],
            "2400.00",
        ],
        [
            "period outside the stay is ignored",
            {
                roomPrice: "300.00",
                periods: [
                    {
                        startDate: "2027-01-10",
                        endDate: "2027-01-12",
                        price: "900.00",
                    },
                ],
            },
            ["300.00", "300.00", "300.00", "300.00", "300.00"],
            "1500.00",
        ],
    ])("%s", (name, overrides, nightPrices, subtotal) => {
        const quote = calculateRoomQuote(buildRoom(overrides), stayDates);

        expect(quote.nights.map((night) => night.appliedPrice)).toEqual(
            nightPrices,
        );
        expect(quote.subtotalAmount).toBe(subtotal);
    });

    it("tags each night with the source that priced it", () => {
        const quote = calculateRoomQuote(
            buildRoom({ roomPrice: "300.00", periods: [period] }),
            stayDates,
        );

        expect(quote.nights.map((night) => night.priceSource)).toEqual([
            PRICE_SOURCES.ROOM,
            PRICE_SOURCES.PERIOD,
            PRICE_SOURCES.PERIOD,
            PRICE_SOURCES.ROOM,
            PRICE_SOURCES.ROOM,
        ]);
    });
});

describe("pricing matrix: rounding down every derived amount (DT020)", () => {
    const oneNight = listStayDates("2026-12-23", "2026-12-24");

    it.each([
        ["333.33", "33.33", "366.66"],
        ["100.09", "10.00", "110.09"],
        ["0.09", "0.00", "0.09"],
        ["999.99", "99.99", "1099.98"],
        ["1.00", "0.10", "1.10"],
    ])(
        "gross %s gives fee and commission %s, total %s",
        (price, tenPercent, total) => {
            const quote = calculateRoomQuote(
                buildRoom({ roomTypePrice: price }),
                oneNight,
            );

            expect(quote.grossAmount).toBe(price);
            expect(quote.serviceFee).toBe(tenPercent);
            expect(quote.platformCommission).toBe(tenPercent);
            expect(quote.totalPrice).toBe(total);
        },
    );

    it("rounds down a promotion discount of a third (R$ 33,333... => 33,33)", () => {
        const quote = calculateRoomQuote(
            buildRoom({ roomTypePrice: "100.00" }),
            oneNight,
            () => ({ promotion: null, discountAmount: "33.3333333" }),
        );

        expect(quote).toMatchObject({
            subtotalAmount: "100.00",
            discountAmount: "33.33",
            grossAmount: "66.67",
            serviceFee: "6.66",
            platformCommission: "6.66",
            totalPrice: "73.33",
        });
    });

    it("rounds down a night price with more than 2 places", () => {
        const quote = calculateRoomQuote(
            buildRoom({ roomTypePrice: "33.339" }),
            oneNight,
        );

        expect(quote.nights[0].appliedPrice).toBe("33.33");
        expect(quote.subtotalAmount).toBe("33.33");
    });

    it("never discounts more than the subtotal nor a negative amount", () => {
        const excessive = calculateRoomQuote(buildRoom(), oneNight, () => ({
            promotion: null,
            discountAmount: "999.00",
        }));
        const negative = calculateRoomQuote(buildRoom(), oneNight, () => ({
            promotion: null,
            discountAmount: "-10.00",
        }));

        expect(excessive.discountAmount).toBe("200.00");
        expect(excessive.totalPrice).toBe("0.00");
        expect(negative.discountAmount).toBe("0.00");
        expect(negative.totalPrice).toBe("220.00");
    });
});

describe("pricing matrix: several rooms and types (RN111)", () => {
    const stayDates = listStayDates("2026-12-24", "2026-12-27");

    it("sums per-item amounts into the reservation totals", () => {
        const items = [
            calculateRoomQuote(
                buildRoom({ roomId: ROOM_A, roomTypePrice: "199.99" }),
                stayDates,
            ),
            calculateRoomQuote(
                buildRoom({
                    roomId: ROOM_B,
                    roomTypePrice: "350.00",
                    roomPrice: "333.33",
                }),
                stayDates,
            ),
            calculateRoomQuote(
                buildRoom({
                    roomId: ROOM_C,
                    roomTypePrice: "120.00",
                    periods: [
                        {
                            startDate: "2026-12-25",
                            endDate: "2026-12-25",
                            price: "180.05",
                        },
                    ],
                }),
                stayDates,
            ),
        ];

        expect(items.map((item) => item.serviceFee)).toEqual([
            "59.99",
            "99.99",
            "42.00",
        ]);
        expect(calculateReservationTotals(items)).toEqual({
            subtotalAmount: "2020.01",
            discountAmount: "0.00",
            grossAmount: "2020.01",
            serviceFee: "201.98",
            platformCommission: "201.98",
            totalAmount: "2221.99",
        });
    });

    it("sums rounded items instead of rounding the reservation total", () => {
        const oneNight = listStayDates("2026-12-24", "2026-12-25");
        const items = [ROOM_A, ROOM_B, ROOM_C].map((roomId) =>
            calculateRoomQuote(
                buildRoom({ roomId, roomTypePrice: "0.09" }),
                oneNight,
            ),
        );

        const totals = calculateReservationTotals(items);

        expect(totals.grossAmount).toBe("0.27");
        expect(totals.serviceFee).toBe("0.00");
        expect(totals.totalAmount).toBe("0.27");
    });
});

describe("pricing matrix: property, total always equals the sum of items", () => {
    const random = createSeededRandom(20261206);
    const scenarios = Array.from({ length: 200 }, (_, index) => {
        const nights = 1 + random(10);
        const checkIn = `2027-01-${String(1 + random(18)).padStart(2, "0")}`;
        const stayDates = listStayDates(
            checkIn,
            `2027-02-${String(nights).padStart(2, "0")}`,
        ).slice(0, nights);
        const rooms = Array.from({ length: 1 + random(4) }, () =>
            buildRoom({
                roomTypePrice: randomPrice(random),
                roomPrice: random(2) === 0 ? null : randomPrice(random),
                periods:
                    random(2) === 0
                        ? []
                        : [
                              {
                                  startDate: stayDates[0],
                                  endDate: stayDates[random(nights)],
                                  price: randomPrice(random),
                              },
                          ],
            }),
        );
        const discountRatio = random(4);
        return { index, stayDates, rooms, discountRatio };
    });

    it.each(scenarios)(
        "scenario $index",
        ({ stayDates, rooms, discountRatio }) => {
            const items = rooms.map((room) =>
                calculateRoomQuote(room, stayDates, ({ subtotalAmount }) => ({
                    promotion: null,
                    discountAmount: subtotalAmount.div(3).times(discountRatio),
                })),
            );
            const totals = calculateReservationTotals(items);

            for (const item of items) {
                const subtotal = sumCents(
                    item.nights.map((night) => night.appliedPrice),
                );
                const gross =
                    toCents(item.subtotalAmount) - toCents(item.discountAmount);
                expect(toCents(item.subtotalAmount)).toBe(subtotal);
                expect(toCents(item.grossAmount)).toBe(gross);
                expect(toCents(item.serviceFee)).toBe(gross / 10n);
                expect(toCents(item.platformCommission)).toBe(gross / 10n);
                expect(toCents(item.totalPrice)).toBe(
                    gross + toCents(item.serviceFee),
                );
            }
            expect(totals.totalAmount).toBe(
                fromCents(sumCents(items.map((item) => item.totalPrice))),
            );
            expect(totals.grossAmount).toBe(
                fromCents(sumCents(items.map((item) => item.grossAmount))),
            );
            expect(totals.serviceFee).toBe(
                fromCents(sumCents(items.map((item) => item.serviceFee))),
            );
            expect(totals.platformCommission).toBe(
                fromCents(
                    sumCents(items.map((item) => item.platformCommission)),
                ),
            );
        },
    );
});

describe("pricing matrix: prices with 3 decimal places are refused on input", () => {
    it.each(["33.333", "10.005", "0.001", 12.345])(
        "price schema refuses %s",
        (price) => {
            expect(priceSchema.safeParse(price).success).toBe(false);
        },
    );

    it.each(["33.33", "10.5", "1", 12.34])(
        "price schema accepts %s with 2 places",
        (price) => {
            expect(priceSchema.safeParse(price).success).toBe(true);
        },
    );

    it("room and period create schemas refuse a 3-place price", () => {
        const room = createRoomSchema.safeParse({ price: "150.999" });
        const period = createRoomPricePeriodSchema.safeParse({
            startDate: "2027-01-10",
            endDate: "2027-01-12",
            price: "150.999",
        });

        expect(room.success).toBe(false);
        expect(room.error.issues.map((issue) => issue.path[0])).toContain(
            "price",
        );
        expect(period.success).toBe(false);
        expect(period.error.issues.map((issue) => issue.path[0])).toContain(
            "price",
        );
    });
});
