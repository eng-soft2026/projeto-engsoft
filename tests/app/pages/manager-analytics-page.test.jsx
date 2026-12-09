import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ManagerAnalyticsPage, {
    metadata,
} from "../../../src/app/(manager)/manager/analytics/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ManagerAnalyticsContent } from "../../../src/modules/dashboard/components/manager-analytics-content.jsx";
import { ManagerDashboardLoading } from "../../../src/modules/dashboard/components/manager-dashboard-content.jsx";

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

describe("ManagerAnalyticsPage", () => {
    beforeEach(() => {
        requirePageRole.mockReset().mockResolvedValue({
            id: "manager-1",
            role: USER_ROLES.MANAGER,
        });
    });

    it("requires a manager and forwards parsed filters", async () => {
        const element = await ManagerAnalyticsPage({
            searchParams: Promise.resolve({
                hotelId: "11111111-1111-4111-8111-111111111111",
                from: "2026-12-01",
                to: "2027-01-01",
            }),
        });

        expect(metadata.title).toBe("Analytics | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.MANAGER]);
        const boundary = findElementByType(element, Suspense);
        expect(boundary.props.fallback.type).toBe(ManagerDashboardLoading);
        const content = findElementByType(boundary, ManagerAnalyticsContent);
        expect(content.props.filters).toEqual({
            hotelId: "11111111-1111-4111-8111-111111111111",
            from: "2026-12-01",
            to: "2027-01-01",
        });
    });

    it("propagates a role guard rejection", async () => {
        const failure = new Error("NEXT_REDIRECT");
        requirePageRole.mockRejectedValue(failure);

        await expect(
            ManagerAnalyticsPage({ searchParams: Promise.resolve({}) }),
        ).rejects.toBe(failure);
    });
});
