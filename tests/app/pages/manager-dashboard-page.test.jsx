import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ManagerDashboardPage, {
    metadata,
} from "../../../src/app/(manager)/manager/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import {
    ManagerDashboardContent,
    ManagerDashboardLoading,
} from "../../../src/modules/dashboard/components/manager-dashboard-content.jsx";

const { requirePageRole } = vi.hoisted(() => ({ requirePageRole: vi.fn() }));

vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));
vi.mock("../../../src/services/manager-dashboard-service.js", () => ({
    managerDashboardService: { getDashboard: vi.fn() },
}));
vi.mock("../../../src/services/hotel-service.js", () => ({
    hotelService: { listManagedHotels: vi.fn() },
}));
vi.mock("../../../src/services/unit-service.js", () => ({
    unitService: { listUnits: vi.fn() },
}));
vi.mock("../../../src/services/room-type-service.js", () => ({
    roomTypeService: { listRoomTypes: vi.fn() },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: USER_ROLES.MANAGER });
const HOTEL_ID = "11111111-1111-4111-8111-111111111111";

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

describe("ManagerDashboardPage", () => {
    beforeEach(() => {
        requirePageRole.mockReset().mockResolvedValue(MANAGER);
    });

    it("requires a manager and passes the parsed filters to the content", async () => {
        const element = await ManagerDashboardPage({
            searchParams: Promise.resolve({
                hotelId: HOTEL_ID,
                unitId: "invalid",
                from: "2026-12-01",
            }),
        });

        expect(metadata.title).toBe("Painel do gestor | Reserva de Hotéis");
        expect(requirePageRole).toHaveBeenCalledWith([USER_ROLES.MANAGER]);
        const boundary = findElementByType(element, Suspense);
        expect(boundary.props.fallback.type).toBe(ManagerDashboardLoading);
        const content = findElementByType(boundary, ManagerDashboardContent);
        expect(content.props).toEqual({
            manager: MANAGER,
            filters: { hotelId: HOTEL_ID },
            periodError: "Informe as datas inicial e final do período.",
        });
    });

    it("propagates the guard rejection", async () => {
        const failure = new Error("NEXT_REDIRECT");
        requirePageRole.mockRejectedValue(failure);

        await expect(
            ManagerDashboardPage({ searchParams: Promise.resolve({}) }),
        ).rejects.toBe(failure);
    });
});
