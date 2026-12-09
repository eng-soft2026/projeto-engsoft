import { describe, expect, it } from "vitest";
import { Decimal } from "../../../src/generated/prisma/internal/prismaNamespace.ts";
import {
    calculateNightDiscount,
    createBestPromotionApplier,
    isPromotionEligible,
    selectBestPromotion,
} from "../../../src/modules/promotions/promotion-selection.js";

const ROOM = Object.freeze({
    roomId: "11111111-1111-4111-8111-111111111111",
    unitId: "22222222-2222-4222-8222-222222222222",
    roomTypeId: "33333333-3333-4333-8333-333333333333",
    hotelId: "44444444-4444-4444-8444-444444444444",
});
const PROMOTION_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PROMOTION_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TODAY = "2026-12-01";
const STAY_DATES = ["2026-12-10", "2026-12-11"];

function buildNights(prices, stayDates = STAY_DATES) {
    return prices.map((price, index) => ({
        stayDate: stayDates[index],
        price: new Decimal(price),
    }));
}

function buildPromotion(overrides = {}) {
    return {
        id: PROMOTION_A,
        name: "Semana do mar",
        discountType: "PERCENTAGE",
        discountValue: "10.00",
        validFrom: "2026-11-01",
        validUntil: "2026-12-31",
        stayFrom: "2026-12-01",
        stayUntil: "2026-12-31",
        minimumNights: 1,
        minimumSubtotalAmount: null,
        usageLimit: null,
        usageCount: 0,
        isActive: true,
        targets: {
            hotelIds: [ROOM.hotelId],
            unitIds: [],
            roomTypeIds: [],
            roomIds: [],
        },
        ...overrides,
    };
}

function buildContext(overrides = {}) {
    const nights = buildNights(["200.00", "200.00"]);
    return {
        room: ROOM,
        stayDates: STAY_DATES,
        subtotalAmount: new Decimal("400.00"),
        nights,
        today: TODAY,
        ...overrides,
    };
}

describe("isPromotionEligible", () => {
    it("accepts an active promotion whose offer and stay windows cover the booking", () => {
        expect(isPromotionEligible(buildPromotion(), buildContext())).toBe(
            true,
        );
    });

    it.each([
        ["inactive", { isActive: false }],
        ["scheduled", { validFrom: "2026-12-02" }],
        ["expired", { validUntil: "2026-11-30" }],
        ["stay starting after check-in", { stayFrom: "2026-12-11" }],
        ["stay ending before the last night", { stayUntil: "2026-12-10" }],
        ["more nights required", { minimumNights: 3 }],
        ["higher minimum subtotal", { minimumSubtotalAmount: "400.01" }],
        ["usage limit reached", { usageLimit: 5, usageCount: 5 }],
        [
            "another hotel",
            {
                targets: {
                    hotelIds: ["55555555-5555-4555-8555-555555555555"],
                    unitIds: [],
                    roomTypeIds: [],
                    roomIds: [],
                },
            },
        ],
    ])("refuses a promotion with %s", (_label, overrides) => {
        expect(
            isPromotionEligible(buildPromotion(overrides), buildContext()),
        ).toBe(false);
    });

    it.each([
        ["validFrom", { validFrom: TODAY }],
        ["validUntil", { validUntil: TODAY }],
        ["minimum subtotal", { minimumSubtotalAmount: "400.00" }],
        ["usage limit", { usageLimit: 5, usageCount: 4 }],
    ])("accepts the inclusive bound of %s", (_label, overrides) => {
        expect(
            isPromotionEligible(buildPromotion(overrides), buildContext()),
        ).toBe(true);
    });

    it.each([
        ["unit", { unitIds: [ROOM.unitId] }],
        ["room type", { roomTypeIds: [ROOM.roomTypeId] }],
        ["room", { roomIds: [ROOM.roomId] }],
    ])("accepts a promotion targeting the %s", (_label, targets) => {
        const promotion = buildPromotion({
            targets: {
                hotelIds: [],
                unitIds: [],
                roomTypeIds: [],
                roomIds: [],
                ...targets,
            },
        });

        expect(isPromotionEligible(promotion, buildContext())).toBe(true);
    });
});

describe("calculateNightDiscount", () => {
    it.each([
        ["PERCENTAGE", "15.00", "333.33", "49.99"],
        ["PERCENTAGE", "70.00", "99.99", "69.99"],
        ["PERCENTAGE", "70.00", "2.00", "1.00"],
        ["FIXED_AMOUNT", "50.00", "200.00", "50.00"],
        ["FIXED_AMOUNT", "50.00", "40.00", "39.00"],
        ["FIXED_AMOUNT", "50.00", "0.50", "0.00"],
    ])(
        "%s of %s on a night of %s discounts %s (rounded down, night never below R$ 1,00)",
        (discountType, discountValue, price, expected) => {
            const discount = calculateNightDiscount(
                buildPromotion({ discountType, discountValue }),
                price,
            );

            expect(discount.toFixed(2)).toBe(expected);
        },
    );
});

describe("selectBestPromotion", () => {
    it("applies only the promotion with the lowest final price", () => {
        const result = selectBestPromotion(
            [
                buildPromotion(),
                buildPromotion({
                    id: PROMOTION_B,
                    name: "Fixo",
                    discountType: "FIXED_AMOUNT",
                    discountValue: "30.00",
                }),
            ],
            buildContext(),
        );

        expect(result.promotion).toEqual({
            id: PROMOTION_B,
            name: "Fixo",
            discountType: "FIXED_AMOUNT",
            discountValue: "30.00",
        });
        expect(result.discountAmount.toFixed(2)).toBe("60.00");
        expect(result.nightDiscounts.map((value) => value.toFixed(2))).toEqual([
            "30.00",
            "30.00",
        ]);
    });

    it("returns no promotion when none is eligible", () => {
        const result = selectBestPromotion(
            [buildPromotion({ isActive: false })],
            buildContext(),
        );

        expect(result.promotion).toBeNull();
        expect(result.discountAmount.toFixed(2)).toBe("0.00");
    });

    it("ignores a promotion whose stay window misses a night", () => {
        const result = selectBestPromotion(
            [
                buildPromotion({
                    discountValue: "50.00",
                    stayUntil: "2026-12-10",
                }),
                buildPromotion({ id: PROMOTION_B }),
            ],
            buildContext(),
        );

        expect(result.promotion.id).toBe(PROMOTION_B);
        expect(result.discountAmount.toFixed(2)).toBe("40.00");
    });

    it("breaks a tie by the lowest promotion id whatever the input order", () => {
        const fixed = buildPromotion({
            id: PROMOTION_B,
            discountType: "FIXED_AMOUNT",
            discountValue: "20.00",
        });
        const percentage = buildPromotion({ id: PROMOTION_A });

        const first = selectBestPromotion([fixed, percentage], buildContext());
        const second = selectBestPromotion([percentage, fixed], buildContext());

        expect(first.promotion.id).toBe(PROMOTION_A);
        expect(second.promotion.id).toBe(PROMOTION_A);
    });

    it("sums the discounts rounded down per night", () => {
        const result = selectBestPromotion(
            [buildPromotion({ discountValue: "15.00" })],
            buildContext({
                nights: buildNights(["333.33", "100.05"]),
                subtotalAmount: new Decimal("433.38"),
            }),
        );

        expect(result.nightDiscounts.map((value) => value.toFixed(2))).toEqual([
            "49.99",
            "15.00",
        ]);
        expect(result.discountAmount.toFixed(2)).toBe("64.99");
    });

    it("skips a promotion that cannot lower the price", () => {
        const result = selectBestPromotion(
            [buildPromotion()],
            buildContext({
                nights: buildNights(["1.00", "1.00"]),
                subtotalAmount: new Decimal("2.00"),
            }),
        );

        expect(result.promotion).toBeNull();
    });
});

describe("createBestPromotionApplier", () => {
    it("applies no promotion without candidates", () => {
        const applyPromotion = createBestPromotionApplier([], TODAY);

        expect(applyPromotion(buildContext()).promotion).toBeNull();
    });

    it("evaluates the candidates for the room on the given day", () => {
        const applyPromotion = createBestPromotionApplier(
            [buildPromotion({ validFrom: "2026-12-02" })],
            TODAY,
        );

        expect(applyPromotion(buildContext()).promotion).toBeNull();
    });
});
