import { afterEach, describe, expect, it, vi } from "vitest";
import {
    CSP_EXTERNAL_ORIGINS,
    CSP_HEADER_NAME,
    HSTS_VALUE,
    buildContentSecurityPolicy,
    buildContentSecurityPolicyDirectives,
    buildSecurityHeaders,
} from "../../src/config/security-headers.js";
import nextConfig from "../../next.config.js";

function toHeaderMap(headers) {
    return Object.fromEntries(headers.map(({ key, value }) => [key, value]));
}

function collectExternalOrigins(directives) {
    return [
        ...new Set(
            Object.values(directives)
                .flat()
                .filter((source) => source.startsWith("https://")),
        ),
    ].sort();
}

describe("security headers", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("sends the CSP in report-only mode with the basic hardening headers", () => {
        const headers = toHeaderMap(
            buildSecurityHeaders({ isProduction: false }),
        );

        expect(Object.keys(headers)).toEqual([
            CSP_HEADER_NAME,
            "X-Content-Type-Options",
            "Referrer-Policy",
            "X-Frame-Options",
            "Permissions-Policy",
        ]);
        expect(CSP_HEADER_NAME).toBe("Content-Security-Policy-Report-Only");
        expect(headers["X-Content-Type-Options"]).toBe("nosniff");
        expect(headers["Referrer-Policy"]).toBe(
            "strict-origin-when-cross-origin",
        );
        expect(headers["X-Frame-Options"]).toBe("DENY");
        expect(headers["Permissions-Policy"]).toContain("camera=()");
    });

    it("adds HSTS only in production", () => {
        const production = toHeaderMap(
            buildSecurityHeaders({ isProduction: true }),
        );
        const development = toHeaderMap(
            buildSecurityHeaders({ isProduction: false }),
        );

        expect(production["Strict-Transport-Security"]).toBe(HSTS_VALUE);
        expect(development).not.toHaveProperty("Strict-Transport-Security");
    });

    it("reads the environment when no option is given", () => {
        vi.stubEnv("NODE_ENV", "production");

        expect(
            toHeaderMap(buildSecurityHeaders())["Strict-Transport-Security"],
        ).toBe(HSTS_VALUE);
    });

    it("allows exactly the expected external origins", () => {
        const directives = buildContentSecurityPolicyDirectives({
            isProduction: true,
        });

        expect(collectExternalOrigins(directives)).toEqual(
            Object.values(CSP_EXTERNAL_ORIGINS).sort(),
        );
        expect(directives["img-src"]).toEqual(
            expect.arrayContaining([
                CSP_EXTERNAL_ORIGINS.cloudinaryImages,
                CSP_EXTERNAL_ORIGINS.openStreetMapTiles,
            ]),
        );
        expect(directives["connect-src"]).toEqual(
            expect.arrayContaining([
                CSP_EXTERNAL_ORIGINS.cloudinaryUpload,
                CSP_EXTERNAL_ORIGINS.stripeApi,
            ]),
        );
        expect(directives["script-src"]).toContain(
            CSP_EXTERNAL_ORIGINS.stripeJs,
        );
        expect(directives["frame-src"]).toEqual([
            CSP_EXTERNAL_ORIGINS.stripeJs,
            CSP_EXTERNAL_ORIGINS.stripeHooks,
        ]);
    });

    it("never allows unsafe-eval in production, only in development", () => {
        expect(
            buildContentSecurityPolicy({ isProduction: true }),
        ).not.toContain("'unsafe-eval'");
        expect(buildContentSecurityPolicy({ isProduction: false })).toContain(
            "'unsafe-eval'",
        );
    });

    it("forbids framing, plugins and foreign base URLs", () => {
        const policy = buildContentSecurityPolicy({ isProduction: true });

        expect(policy).toContain("frame-ancestors 'none'");
        expect(policy).toContain("object-src 'none'");
        expect(policy).toContain("base-uri 'self'");
        expect(policy.startsWith("default-src 'self'; ")).toBe(true);
    });

    it("applies the headers to every route through next.config", async () => {
        const [rule] = await nextConfig.headers();

        expect(rule.source).toBe("/:path*");
        expect(rule.headers.map(({ key }) => key)).toContain(CSP_HEADER_NAME);
    });
});
