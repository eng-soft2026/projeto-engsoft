import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as postClick } from "../../../../src/app/api/search/clicks/route.js";
import { POST as postImpressions } from "../../../../src/app/api/search/impressions/route.js";
import {
    ERROR_CODES,
    NotFoundError,
    RateLimitError,
} from "../../../../src/lib/errors.js";
import { createJsonRequest } from "../../../helpers/http.js";

const { getCurrentUser, recordImpressions, recordClick } = vi.hoisted(() => ({
    getCurrentUser: vi.fn(),
    recordImpressions: vi.fn(),
    recordClick: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({
    getCurrentUser,
}));
vi.mock("../../../../src/services/search-metrics-service.js", () => ({
    searchMetricsService: { recordImpressions, recordClick },
}));

const IMPRESSIONS_URL = "http://localhost/api/search/impressions";
const CLICKS_URL = "http://localhost/api/search/clicks";
const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const IP_HEADERS = Object.freeze({
    "x-forwarded-for": "203.0.113.7, 10.0.0.1",
});

function buildUnitIds(count) {
    return Array.from(
        { length: count },
        (_, index) =>
            `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    );
}

describe("POST /api/search/impressions", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getCurrentUser.mockResolvedValue(null);
        recordImpressions.mockResolvedValue({ recorded: 1 });
    });

    it("records an anonymous batch with the client IP", async () => {
        const response = await postImpressions(
            createJsonRequest(
                IMPRESSIONS_URL,
                "POST",
                { unitIds: [UNIT_ID] },
                IP_HEADERS,
            ),
        );

        expect(response.status).toBe(201);
        expect((await response.json()).data).toEqual({ recorded: 1 });
        expect(recordImpressions).toHaveBeenCalledWith(
            { unitIds: [UNIT_ID] },
            { user: null, ipAddress: "203.0.113.7" },
        );
    });

    it("passes the signed-in user", async () => {
        getCurrentUser.mockResolvedValue(CUSTOMER);

        await postImpressions(
            createJsonRequest(IMPRESSIONS_URL, "POST", { unitIds: [UNIT_ID] }),
        );

        expect(recordImpressions).toHaveBeenCalledWith(
            { unitIds: [UNIT_ID] },
            { user: CUSTOMER, ipAddress: null },
        );
    });

    it("answers 400 for a batch above the ceiling", async () => {
        const response = await postImpressions(
            createJsonRequest(IMPRESSIONS_URL, "POST", {
                unitIds: buildUnitIds(101),
            }),
        );

        expect(response.status).toBe(400);
        expect((await response.json()).error.code).toBe(
            ERROR_CODES.VALIDATION_ERROR,
        );
        expect(recordImpressions).not.toHaveBeenCalled();
    });

    it("answers 429 with Retry-After when rate limited", async () => {
        recordImpressions.mockRejectedValue(
            new RateLimitError("Muitas requisições.", 45),
        );

        const response = await postImpressions(
            createJsonRequest(IMPRESSIONS_URL, "POST", { unitIds: [UNIT_ID] }),
        );

        expect(response.status).toBe(429);
        expect(response.headers.get("Retry-After")).toBe("45");
    });
});

describe("POST /api/search/clicks", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getCurrentUser.mockResolvedValue(null);
        recordClick.mockResolvedValue({ recorded: 1 });
    });

    it("records a click", async () => {
        const response = await postClick(
            createJsonRequest(
                CLICKS_URL,
                "POST",
                { unitId: UNIT_ID },
                IP_HEADERS,
            ),
        );

        expect(response.status).toBe(201);
        expect(recordClick).toHaveBeenCalledWith(
            { unitId: UNIT_ID },
            { user: null, ipAddress: "203.0.113.7" },
        );
    });

    it("answers 400 for an invalid unit id", async () => {
        const response = await postClick(
            createJsonRequest(CLICKS_URL, "POST", { unitId: "unit-1" }),
        );

        expect(response.status).toBe(400);
        expect(recordClick).not.toHaveBeenCalled();
    });

    it("answers 404 for a unit that is not public", async () => {
        recordClick.mockRejectedValue(
            new NotFoundError(ERROR_CODES.UNIT_NOT_FOUND, "Não encontrada."),
        );

        const response = await postClick(
            createJsonRequest(CLICKS_URL, "POST", { unitId: UNIT_ID }),
        );

        expect(response.status).toBe(404);
        expect((await response.json()).error.code).toBe(
            ERROR_CODES.UNIT_NOT_FOUND,
        );
    });

    it("answers 429 with Retry-After when rate limited", async () => {
        recordClick.mockRejectedValue(
            new RateLimitError("Muitas requisições.", 30),
        );

        const response = await postClick(
            createJsonRequest(CLICKS_URL, "POST", { unitId: UNIT_ID }),
        );

        expect(response.status).toBe(429);
        expect(response.headers.get("Retry-After")).toBe("30");
    });
});
