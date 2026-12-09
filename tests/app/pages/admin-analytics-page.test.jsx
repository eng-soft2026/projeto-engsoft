import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminAnalyticsPage, {
    metadata,
} from "../../../src/app/(admin)/admin/analytics/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { AdminAnalyticsContent } from "../../../src/modules/dashboard/components/admin-analytics-content.jsx";
import { AdminDashboardLoading } from "../../../src/modules/dashboard/components/admin-dashboard-content.jsx";

const { requirePageRole } = vi.hoisted(() => ({ requirePageRole: vi.fn() }));
vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));

function findElementByType(element, type) {
    if (!element || typeof element !== "object") {
        return null;
    }
    if (element.type === type) {
        return element;
    }
    const children = [element.props?.children].flat();
    for (const child of children) {
        const match = findElementByType(child, type);
        if (match) {
            return match;
        }
    }
    return null;
}

describe("AdminAnalyticsPage", () => {
    beforeEach(() => {
        requirePageRole.mockReset().mockResolvedValue({
            id: "admin-1",
            role: USER_ROLES.ADMIN,
        });
    });

    it("requires an admin and forwards the selected period", async () => {
        const element = await AdminAnalyticsPage({
            searchParams: Promise.resolve({
                from: "2026-12-01",
                to: "2027-01-01",
            }),
        });

        expect(metadata.title).toBe("Analytics global | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.ADMIN]);
        const boundary = findElementByType(element, Suspense);
        expect(boundary.props.fallback.type).toBe(AdminDashboardLoading);
        const content = findElementByType(boundary, AdminAnalyticsContent);
        expect(content.props.filters).toEqual({
            from: "2026-12-01",
            to: "2027-01-01",
        });
    });

    it("propagates a role guard rejection", async () => {
        const failure = new Error("NEXT_REDIRECT");
        requirePageRole.mockRejectedValue(failure);

        await expect(
            AdminAnalyticsPage({ searchParams: Promise.resolve({}) }),
        ).rejects.toBe(failure);
    });
});
