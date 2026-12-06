import { expect, test } from "@playwright/test";
import { expectNoSeriousViolations } from "./support/a11y.js";

const PUBLIC_PAGES = [
    { name: "home", path: "/" },
    {
        name: "search results",
        path: "/search?q=Gramado&adults=2&children=0&rooms=1",
    },
    { name: "login", path: "/login" },
    { name: "register", path: "/register" },
];

for (const { name, path } of PUBLIC_PAGES) {
    test(`${name} page has no serious accessibility violations`, async ({
        page,
    }) => {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await page.waitForLoadState("networkidle");

        await expectNoSeriousViolations(page);
    });
}
