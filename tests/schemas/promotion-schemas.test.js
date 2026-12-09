import { describe, expect, it } from "vitest";
import {
    createPromotionSchema,
    promotionQuerySchema,
    updatePromotionSchema,
} from "../../src/schemas/promotion-schemas.js";
import { buildPromotionInput } from "../helpers/factories/index.js";
import { HOTEL_ID } from "../helpers/http.js";

function buildTargets(count) {
    return Array.from({ length: count }, (_item, index) => ({
        type: "ROOM",
        id: `3f1c2a4e-8b7d-4c6a-9e21-${String(index).padStart(12, "0")}`,
    }));
}

describe("createPromotionSchema", () => {
    it("fills the optional fields and normalizes the money", () => {
        const input = buildPromotionInput({ discountValue: 12.5 });

        expect(createPromotionSchema.parse(input)).toEqual({
            ...input,
            discountValue: "12.50",
            minimumNights: 1,
            minimumSubtotalAmount: null,
            usageLimit: null,
            isActive: true,
        });
    });

    it.each([
        ["name", "  "],
        ["name", "n".repeat(151)],
        ["discountType", "COUPON"],
        ["discountValue", "10.001"],
        ["discountValue", "-1"],
        ["validFrom", "2026-02-30"],
        ["validUntil", undefined],
        ["stayFrom", "10/12/2026"],
        ["stayUntil", null],
        ["minimumNights", 0],
        ["minimumNights", 1.5],
        ["minimumSubtotalAmount", "0"],
        ["usageLimit", 0],
        ["usageLimit", 1000001],
        ["isActive", "sim"],
        ["targets", []],
        ["targets", buildTargets(101)],
        ["targets", [{ type: "CITY", id: HOTEL_ID }]],
        ["targets", [{ type: "ROOM", id: "1" }]],
        [
            "targets",
            [
                { type: "ROOM", id: HOTEL_ID },
                { type: "ROOM", id: HOTEL_ID },
            ],
        ],
    ])("refuses an invalid %s", (field, value) => {
        const result = createPromotionSchema.safeParse(
            buildPromotionInput({ [field]: value }),
        );

        expect(result.success).toBe(false);
        expect(result.error.issues[0].path[0]).toBe(field);
    });

    it("accepts 100 targets", () => {
        const input = buildPromotionInput({ targets: buildTargets(100) });

        expect(createPromotionSchema.safeParse(input).success).toBe(true);
    });
});

describe("updatePromotionSchema", () => {
    it("keeps only the fields sent and allows clearing the limits", () => {
        const changes = { minimumSubtotalAmount: null, usageLimit: null };

        expect(updatePromotionSchema.parse(changes)).toEqual(changes);
    });

    it.each([[{}], [{ isActive: false }]])(
        "refuses %j, which changes nothing here",
        (changes) => {
            expect(updatePromotionSchema.safeParse(changes).success).toBe(
                false,
            );
        },
    );
});

describe("promotionQuerySchema", () => {
    it("paginates by default and checks the hotel", () => {
        expect(promotionQuerySchema.parse({ hotelId: HOTEL_ID })).toMatchObject(
            { hotelId: HOTEL_ID, page: 1 },
        );
        expect(promotionQuerySchema.safeParse({ hotelId: "1" }).success).toBe(
            false,
        );
    });
});
