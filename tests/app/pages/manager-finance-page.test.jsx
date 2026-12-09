import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ManagerFinancePage, {
    metadata,
} from "../../../src/app/(manager)/manager/finance/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ManagerDashboardLoading } from "../../../src/modules/dashboard/components/manager-dashboard-content.jsx";
import { ManagerFinanceContent } from "../../../src/modules/dashboard/components/manager-finance-content.jsx";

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

describe("ManagerFinancePage", () => {
    beforeEach(() =>
        requirePageRole
            .mockReset()
            .mockResolvedValue({ id: "manager-1", role: USER_ROLES.MANAGER }),
    );

    it("requires manager access and forwards valid filters", async () => {
        const element = await ManagerFinancePage({
            searchParams: Promise.resolve({
                hotelId: "11111111-1111-4111-8111-111111111111",
                from: "2026-12-01",
                to: "2027-01-01",
            }),
        });

        expect(metadata.title).toBe("Financeiro | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.MANAGER]);
        const boundary = findElementByType(element, Suspense);
        expect(boundary.props.fallback.type).toBe(ManagerDashboardLoading);
        const content = findElementByType(boundary, ManagerFinanceContent);
        expect(content.props.filters).toEqual({
            hotelId: "11111111-1111-4111-8111-111111111111",
            from: "2026-12-01",
            to: "2027-01-01",
        });
    });

    it("drops invalid filters and reports invalid periods", async () => {
        const element = await ManagerFinancePage({
            searchParams: Promise.resolve({
                hotelId: "invalid",
                from: "2026-12-01",
            }),
        });

        const boundary = findElementByType(element, Suspense);
        const content = findElementByType(boundary, ManagerFinanceContent);
        expect(content.props.filters).toEqual({});
        expect(content.props.periodError).toBe(
            "Informe as datas inicial e final do período.",
        );
    });
});
