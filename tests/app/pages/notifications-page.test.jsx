import { describe, expect, it, vi } from "vitest";
import NotificationsPage from "../../../src/app/notifications/page.jsx";
import { auth } from "../../../src/modules/auth/auth.js";

vi.mock("../../../src/modules/auth/auth.js", () => ({ auth: vi.fn() }));

describe("NotificationsPage", () => {
    it("redirects visitors to login", async () => {
        auth.mockResolvedValue(null);

        await expect(NotificationsPage({})).rejects.toMatchObject({
            digest: expect.stringContaining("NEXT_REDIRECT;replace;/login;"),
        });
    });
});
