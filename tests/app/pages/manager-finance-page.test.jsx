import { beforeEach, describe, expect, it, vi } from "vitest";
import ManagerFinancePage, {
    metadata,
} from "../../../src/app/(manager)/manager/finance/page.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";

const { requirePageRole } = vi.hoisted(() => ({ requirePageRole: vi.fn() }));
vi.mock("../../../src/modules/auth/guards.js", () => ({ requirePageRole }));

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
        expect(element.props.children[2].props.children.props.filters).toEqual({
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

        expect(element.props.children[2].props.children.props.filters).toEqual(
            {},
        );
        expect(element.props.children[2].props.children.props.periodError).toBe(
            "Informe as datas inicial e final do período.",
        );
    });
});
