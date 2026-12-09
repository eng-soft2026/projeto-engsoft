import { describe, expect, it } from "vitest";
import {
    buildManagerReviewsHref,
    getReportStatusBadge,
    readManagerReviewQuery,
} from "../../../src/modules/reviews/manager-review-labels.js";

const HOTEL_ID = "11111111-1111-4111-8111-111111111111";

describe("readManagerReviewQuery", () => {
    it("reads a valid hotel and page", () => {
        expect(
            readManagerReviewQuery({ hotelId: HOTEL_ID, page: "3" }),
        ).toEqual({ hotelId: HOTEL_ID, page: 3, pageSize: 10 });
    });

    it.each([
        [{}, undefined, 1],
        [{ hotelId: "abc", page: "0" }, undefined, 1],
        [{ hotelId: "  ", page: "x" }, undefined, 1],
    ])("falls back for %o", (searchParams, hotelId, page) => {
        expect(readManagerReviewQuery(searchParams)).toEqual({
            hotelId,
            page,
            pageSize: 10,
        });
    });
});

describe("buildManagerReviewsHref", () => {
    it("keeps the hotel and pages after the first", () => {
        expect(buildManagerReviewsHref()).toBe("/manager/reviews");
        expect(buildManagerReviewsHref({ hotelId: HOTEL_ID }, 1)).toBe(
            `/manager/reviews?hotelId=${HOTEL_ID}`,
        );
        expect(buildManagerReviewsHref({ hotelId: HOTEL_ID }, 2)).toBe(
            `/manager/reviews?hotelId=${HOTEL_ID}&page=2`,
        );
    });
});

describe("getReportStatusBadge", () => {
    it.each([
        ["PENDING", "Denúncia em análise", "warning"],
        ["ACCEPTED", "Denúncia aceita: avaliação oculta", "success"],
        ["REJECTED", "Denúncia rejeitada: avaliação mantida", "neutral"],
        ["UNKNOWN", "Denúncia em análise", "warning"],
    ])("labels %s", (status, label, tone) => {
        expect(getReportStatusBadge(status)).toEqual({ label, tone });
    });
});
