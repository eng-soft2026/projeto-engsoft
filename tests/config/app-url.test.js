import { describe, expect, it } from "vitest";
import { buildAppUrl } from "../../src/config/app-url.js";

describe("buildAppUrl", () => {
    it.each([
        "https://hotel.example.com",
        "https://hotel.example.com/",
        "https://hotel.example.com/api/auth",
    ])("builds the link from the origin of %s", (authUrl) => {
        expect(buildAppUrl("/login", { AUTH_URL: authUrl })).toBe(
            "https://hotel.example.com/login",
        );
    });

    it("throws when AUTH_URL is missing", () => {
        expect(() => buildAppUrl("/login", {})).toThrow(
            "AUTH_URL is not defined",
        );
    });
});
