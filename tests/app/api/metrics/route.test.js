import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../src/app/api/metrics/route.js";
import {
    ForbiddenError,
    UnauthorizedError,
} from "../../../../src/lib/errors.js";

const { requireRole, renderMetrics } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    renderMetrics: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/metrics-service.js", () => ({
    metricsService: { renderMetrics },
}));

const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8";

function createGetRequest() {
    return new Request("http://localhost/api/metrics");
}

describe("GET /api/metrics", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(ADMIN);
        renderMetrics.mockResolvedValue({
            contentType: CONTENT_TYPE,
            body: 'hotel_booking_reservations_total{event="created"} 1',
        });
    });

    it("returns the metrics in the Prometheus text format to an administrator", async () => {
        const response = await GET(createGetRequest());

        expect(response.status).toBe(200);
        expect(response.headers.get("content-type")).toBe(CONTENT_TYPE);
        expect(response.headers.get("cache-control")).toBe("no-store");
        expect(await response.text()).toBe(
            'hotel_booking_reservations_total{event="created"} 1',
        );
        expect(requireRole).toHaveBeenCalledWith(["ADMIN"]);
    });

    it("returns 401 without a session", async () => {
        requireRole.mockRejectedValueOnce(new UnauthorizedError("Sem sessão."));

        const response = await GET(createGetRequest());

        expect(response.status).toBe(401);
        expect(renderMetrics).not.toHaveBeenCalled();
    });

    it("returns 403 for a user that is not an administrator", async () => {
        requireRole.mockRejectedValueOnce(new ForbiddenError("Sem acesso."));

        const response = await GET(createGetRequest());

        expect(response.status).toBe(403);
        expect(renderMetrics).not.toHaveBeenCalled();
    });
});
