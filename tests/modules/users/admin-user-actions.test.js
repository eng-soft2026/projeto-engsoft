import { describe, expect, it } from "vitest";
import {
    ADMIN_USER_ACTIONS,
    ADMIN_USER_REASON_MAX_LENGTH,
    buildAdminUserActionRequest,
    getAdminUserAction,
    isSelfDeactivation,
    validateAdminUserReason,
} from "../../../src/modules/users/admin-user-actions.js";

describe("getAdminUserAction", () => {
    it("deactivates an active user and reactivates an inactive one", () => {
        expect(getAdminUserAction({ isActive: true })).toBe(
            ADMIN_USER_ACTIONS.DEACTIVATE,
        );
        expect(getAdminUserAction({ isActive: false })).toBe(
            ADMIN_USER_ACTIONS.REACTIVATE,
        );
    });
});

describe("isSelfDeactivation", () => {
    it("is true only for the active current admin", () => {
        expect(isSelfDeactivation({ id: "a", isActive: true }, "a")).toBe(true);
        expect(isSelfDeactivation({ id: "a", isActive: false }, "a")).toBe(
            false,
        );
        expect(isSelfDeactivation({ id: "b", isActive: true }, "a")).toBe(
            false,
        );
    });
});

describe("validateAdminUserReason", () => {
    it("requires a non-blank reason", () => {
        expect(validateAdminUserReason("")).toBe("Informe o motivo da ação.");
        expect(validateAdminUserReason("   ")).toBe(
            "Informe o motivo da ação.",
        );
        expect(validateAdminUserReason()).toBe("Informe o motivo da ação.");
    });

    it("limits the trimmed reason length", () => {
        expect(
            validateAdminUserReason(
                "x".repeat(ADMIN_USER_REASON_MAX_LENGTH + 1),
            ),
        ).toBe(
            `O motivo deve ter no máximo ${ADMIN_USER_REASON_MAX_LENGTH} caracteres.`,
        );
        expect(
            validateAdminUserReason(
                ` ${"x".repeat(ADMIN_USER_REASON_MAX_LENGTH)} `,
            ),
        ).toBeNull();
    });
});

describe("buildAdminUserActionRequest", () => {
    it("posts the trimmed reason to the action route", () => {
        expect(
            buildAdminUserActionRequest(
                "user-1",
                ADMIN_USER_ACTIONS.REACTIVATE,
                "  conta regularizada ",
            ),
        ).toEqual({
            path: "/api/admin/users/user-1/reactivate",
            options: {
                method: "POST",
                body: { reason: "conta regularizada" },
            },
        });
    });
});
