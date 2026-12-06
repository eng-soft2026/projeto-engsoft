import { expect, test } from "@playwright/test";

const HEADERS = Object.freeze([
    "content-security-policy-report-only",
    "x-content-type-options",
    "referrer-policy",
    "x-frame-options",
    "permissions-policy",
]);

test("pages and API routes carry the security headers", async ({
    page,
    request,
}) => {
    const pageResponse = await page.goto("/");
    const apiResponse = await request.get("/api/health");

    for (const response of [pageResponse, apiResponse]) {
        const headers = response.headers();
        for (const name of HEADERS) {
            expect(headers[name], name).toBeTruthy();
        }
        expect(headers["content-security-policy-report-only"]).not.toContain(
            "'unsafe-eval'",
        );
    }
    await expect(
        page.getByRole("heading", {
            level: 1,
            name: "Encontre sua hospedagem",
        }),
    ).toBeVisible();
});
