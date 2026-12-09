import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ACTIVATE } from "../../../../src/app/api/manager/promotions/[id]/activate/route.js";
import { POST as DEACTIVATE } from "../../../../src/app/api/manager/promotions/[id]/deactivate/route.js";
import { PATCH } from "../../../../src/app/api/manager/promotions/[id]/route.js";
import { GET, POST } from "../../../../src/app/api/manager/promotions/route.js";
import { ConflictError } from "../../../../src/lib/errors.js";
import { buildPromotionInput } from "../../../helpers/factories/index.js";
import {
    HOTEL_ID as PROMOTION_ID,
    createJsonRequest,
    createRouteContext,
} from "../../../helpers/http.js";

const { requireRole, service } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    service: {
        listPromotions: vi.fn(),
        createPromotion: vi.fn(),
        updatePromotion: vi.fn(),
        activatePromotion: vi.fn(),
        deactivatePromotion: vi.fn(),
    },
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/promotion-service.js", () => ({
    promotionService: service,
}));

const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const URL = "http://localhost/api/manager/promotions";
const REQUEST_CONTEXT = expect.objectContaining({
    requestId: expect.any(String),
});

describe("/api/manager/promotions", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(MANAGER);
        for (const operation of Object.values(service)) {
            operation.mockResolvedValue({ id: PROMOTION_ID });
        }
    });

    it("GET passes the filters", async () => {
        const response = await GET(
            new Request(`${URL}?hotelId=${PROMOTION_ID}&page=2`),
        );

        expect(response.status).toBe(200);
        expect(requireRole).toHaveBeenCalledWith(["MANAGER"]);
        expect(service.listPromotions).toHaveBeenCalledWith(
            MANAGER,
            expect.objectContaining({ hotelId: PROMOTION_ID, page: 2 }),
        );
    });

    it("GET answers 400 for an invalid filter", async () => {
        const response = await GET(new Request(`${URL}?hotelId=1`));

        expect(response.status).toBe(400);
    });

    it("POST creates the promotion", async () => {
        const input = buildPromotionInput();

        const response = await POST(createJsonRequest(URL, "POST", input));

        expect(response.status).toBe(201);
        expect(service.createPromotion).toHaveBeenCalledWith(
            MANAGER,
            expect.objectContaining(input),
            REQUEST_CONTEXT,
        );
    });

    it("POST answers 400 without targets", async () => {
        const response = await POST(
            createJsonRequest(
                URL,
                "POST",
                buildPromotionInput({ targets: [] }),
            ),
        );

        expect(response.status).toBe(400);
        expect(service.createPromotion).not.toHaveBeenCalled();
    });

    it("PATCH passes only the changes", async () => {
        const response = await PATCH(
            createJsonRequest(`${URL}/${PROMOTION_ID}`, "PATCH", {
                name: "Verão",
            }),
            createRouteContext(),
        );

        expect(response.status).toBe(200);
        expect(service.updatePromotion).toHaveBeenCalledWith(
            MANAGER,
            PROMOTION_ID,
            { name: "Verão" },
            REQUEST_CONTEXT,
        );
    });

    it("PATCH answers 400 for an empty body", async () => {
        const response = await PATCH(
            createJsonRequest(`${URL}/${PROMOTION_ID}`, "PATCH", {}),
            createRouteContext(),
        );

        expect(response.status).toBe(400);
    });

    it.each([
        ["activatePromotion", ACTIVATE],
        ["deactivatePromotion", DEACTIVATE],
    ])("%s works without a body", async (operation, handler) => {
        const request = () => new Request(URL, { method: "POST" });
        const changed = await handler(request(), createRouteContext());
        service[operation].mockRejectedValue(
            new ConflictError("PROMOTION_EXPIRED", "Validade encerrada."),
        );
        const refused = await handler(request(), createRouteContext());

        expect(changed.status).toBe(200);
        expect(service[operation]).toHaveBeenCalledWith(
            MANAGER,
            PROMOTION_ID,
            REQUEST_CONTEXT,
        );
        expect(refused.status).toBe(409);
        expect((await refused.json()).error.code).toBe("PROMOTION_EXPIRED");
    });
});
