import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../../../src/app/api/home/route.js";
import { logger } from "../../../../src/lib/logger.js";

const { getHome } = vi.hoisted(() => ({ getHome: vi.fn() }));

vi.mock("../../../../src/services/home-service.js", () => ({
    homeService: { getHome },
}));

const HOME_URL = "http://localhost/api/home";

describe("GET /api/home", () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.clearAllMocks();
    });

    it("answers the home sections without authentication", async () => {
        const home = {
            popularDestinations: [{ city: "Santos", state: "SP", checkIns: 3 }],
            topRatedHotels: [],
            offers: [],
        };
        getHome.mockResolvedValue(home);

        const response = await GET(new Request(HOME_URL));

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual(home);
        expect(getHome).toHaveBeenCalledOnce();
    });

    it("answers 500 without leaking the error", async () => {
        vi.spyOn(logger, "error").mockImplementation(() => {});
        getHome.mockRejectedValue(new Error("database down"));

        const response = await GET(new Request(HOME_URL));
        const body = await response.json();

        expect(response.status).toBe(500);
        expect(JSON.stringify(body)).not.toContain("database down");
    });
});
