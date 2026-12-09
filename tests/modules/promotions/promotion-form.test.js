import { describe, expect, it } from "vitest";
import {
    FIXED_DISCOUNT_MESSAGE,
    PAST_VALIDITY_MESSAGE,
    PERCENTAGE_DISCOUNT_MESSAGE,
    PROMOTION_FORM_DEFAULT_VALUES,
    STAY_RANGE_MESSAGE,
    TARGETS_REQUIRED_MESSAGE,
    VALIDITY_RANGE_MESSAGE,
    buildPromotionChanges,
    createPromotionFormSchema,
    fromTargetKey,
    toCreatePromotionPayload,
    toPromotionFormValues,
    toTargetKey,
} from "../../../src/modules/promotions/promotion-form.js";

const TODAY = "2027-01-10";
const HOTEL_ID = "11111111-1111-4111-8111-111111111111";
const ROOM_ID = "22222222-2222-4222-8222-222222222222";

function buildValues(overrides = {}) {
    return {
        ...PROMOTION_FORM_DEFAULT_VALUES,
        name: "Verão",
        discountValue: "15",
        validFrom: "2027-01-10",
        validUntil: "2027-02-28",
        stayFrom: "2027-01-15",
        stayUntil: "2027-03-15",
        targets: [`HOTEL:${HOTEL_ID}`],
        ...overrides,
    };
}

function buildPromotion(overrides = {}) {
    return {
        id: "promotion-1",
        hotelId: HOTEL_ID,
        name: "Verão",
        discountType: "PERCENTAGE",
        discountValue: "15.00",
        validFrom: "2027-01-01",
        validUntil: "2027-01-05",
        stayFrom: "2027-01-15",
        stayUntil: "2027-03-15",
        minimumNights: 2,
        minimumSubtotalAmount: null,
        usageLimit: null,
        usageCount: 0,
        isActive: true,
        status: "EXPIRED",
        targets: [{ type: "HOTEL", id: HOTEL_ID, name: "Pousada" }],
        ...overrides,
    };
}

function parse(values, options = { today: TODAY }) {
    return createPromotionFormSchema(options).safeParse(values);
}

function messagesOf(result) {
    return result.error.issues.map((issue) => issue.message);
}

describe("promotion form schema", () => {
    it.each(["1", "70", "12,5"])("accepts a %s%% discount", (value) => {
        expect(parse(buildValues({ discountValue: value })).success).toBe(true);
    });

    it.each(["0,99", "70,01", "71"])("refuses a %s%% discount", (value) => {
        const result = parse(buildValues({ discountValue: value }));

        expect(messagesOf(result)).toContain(PERCENTAGE_DISCOUNT_MESSAGE);
    });

    it("accepts a fixed discount from R$ 1,00 per night", () => {
        const result = parse(
            buildValues({ discountType: "FIXED_AMOUNT", discountValue: "1" }),
        );

        expect(result.success).toBe(true);
        expect(result.data.discountValue).toBe("1.00");
    });

    it("refuses a fixed discount below R$ 1,00", () => {
        const result = parse(
            buildValues({
                discountType: "FIXED_AMOUNT",
                discountValue: "0,99",
            }),
        );

        expect(messagesOf(result)).toContain(FIXED_DISCOUNT_MESSAGE);
    });

    it("refuses inverted validity and stay periods", () => {
        const result = parse(
            buildValues({
                validFrom: "2027-02-01",
                validUntil: "2027-01-31",
                stayFrom: "2027-03-01",
                stayUntil: "2027-02-28",
            }),
        );

        expect(messagesOf(result)).toEqual(
            expect.arrayContaining([
                VALIDITY_RANGE_MESSAGE,
                STAY_RANGE_MESSAGE,
            ]),
        );
    });

    it("refuses a validity that already ended unless it is unchanged", () => {
        const values = buildValues({
            validFrom: "2027-01-01",
            validUntil: "2027-01-05",
        });

        expect(messagesOf(parse(values))).toContain(PAST_VALIDITY_MESSAGE);
        expect(
            parse(values, { today: TODAY, originalValidUntil: "2027-01-05" })
                .success,
        ).toBe(true);
    });

    it("requires a target and bounded counts", () => {
        const result = parse(
            buildValues({ targets: [], minimumNights: "0", usageLimit: "1,5" }),
        );

        expect(messagesOf(result)).toEqual(
            expect.arrayContaining([
                TARGETS_REQUIRED_MESSAGE,
                "O mínimo de noites deve ser um número inteiro de 1 a 365.",
                "O limite de usos deve ser um número inteiro de 1 a 1000000.",
            ]),
        );
    });

    it("turns empty optional fields into null", () => {
        const result = parse(
            buildValues({ minimumSubtotalAmount: "", usageLimit: "" }),
        );

        expect(result.data).toMatchObject({
            minimumNights: 1,
            minimumSubtotalAmount: null,
            usageLimit: null,
        });
    });
});

describe("promotion form payloads", () => {
    it("round trips target keys", () => {
        const target = { type: "ROOM", id: ROOM_ID };

        expect(fromTargetKey(toTargetKey(target))).toEqual(target);
    });

    it("builds the create payload with targets", () => {
        const parsed = parse(
            buildValues({
                minimumSubtotalAmount: "300",
                usageLimit: "50",
                targets: [`HOTEL:${HOTEL_ID}`, `ROOM:${ROOM_ID}`],
            }),
        ).data;

        expect(toCreatePromotionPayload(parsed)).toEqual({
            name: "Verão",
            discountType: "PERCENTAGE",
            discountValue: "15.00",
            validFrom: "2027-01-10",
            validUntil: "2027-02-28",
            stayFrom: "2027-01-15",
            stayUntil: "2027-03-15",
            minimumNights: 1,
            minimumSubtotalAmount: "300.00",
            usageLimit: 50,
            isActive: true,
            targets: [
                { type: "HOTEL", id: HOTEL_ID },
                { type: "ROOM", id: ROOM_ID },
            ],
        });
    });

    it("fills the form from a promotion", () => {
        expect(
            toPromotionFormValues(
                buildPromotion({ minimumSubtotalAmount: "250.50" }),
            ),
        ).toMatchObject({
            discountValue: "15,00",
            minimumNights: "2",
            minimumSubtotalAmount: "250,50",
            usageLimit: "",
            targets: [`HOTEL:${HOTEL_ID}`],
        });
    });

    it("sends only the changed fields on edit", () => {
        const promotion = buildPromotion();
        const values = createPromotionFormSchema({
            today: TODAY,
            originalValidUntil: promotion.validUntil,
        }).parse({ ...toPromotionFormValues(promotion), name: "Verão 2027" });

        expect(buildPromotionChanges(promotion, values)).toEqual({
            name: "Verão 2027",
        });
    });

    it("sends the whole target list when it changes", () => {
        const promotion = buildPromotion();
        const values = createPromotionFormSchema({
            today: TODAY,
            originalValidUntil: promotion.validUntil,
        }).parse({
            ...toPromotionFormValues(promotion),
            targets: [`ROOM:${ROOM_ID}`],
        });

        expect(buildPromotionChanges(promotion, values)).toEqual({
            targets: [{ type: "ROOM", id: ROOM_ID }],
        });
    });
});
