import { Suspense } from "react";
import { describe, expect, it, vi } from "vitest";
import AdminDashboardPage, {
    metadata,
} from "../../../src/app/(admin)/admin/page.jsx";
import {
    AdminDashboardContent,
    AdminDashboardLoading,
} from "../../../src/modules/dashboard/components/admin-dashboard-content.jsx";

vi.mock("../../../src/services/admin-dashboard-service.js", () => ({
    adminDashboardService: { getDashboard: vi.fn() },
}));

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

describe("AdminDashboardPage", () => {
    it("wraps the dashboard content in a suspense boundary with a loading fallback", () => {
        const element = AdminDashboardPage();

        expect(metadata.title).toBe("Painel admin | Reserva de Hotéis");
        const boundary = findElementByType(element, Suspense);
        expect(boundary.props.fallback.type).toBe(AdminDashboardLoading);
        expect(
            findElementByType(boundary, AdminDashboardContent),
        ).not.toBeNull();
    });
});
