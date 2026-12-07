import { describe, expect, it } from "vitest";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import {
    USER_ROLE_OPTIONS,
    getUserRoleLabel,
} from "../../../src/modules/users/user-role-labels.js";

describe("getUserRoleLabel", () => {
    it.each([
        [USER_ROLES.CUSTOMER, "Cliente"],
        [USER_ROLES.MANAGER, "Gestor de hotel"],
        [USER_ROLES.ADMIN, "Administrador"],
    ])("labels %s in Portuguese", (role, label) => {
        expect(getUserRoleLabel(role)).toBe(label);
    });

    it("falls back to the raw role", () => {
        expect(getUserRoleLabel("UNKNOWN")).toBe("UNKNOWN");
    });
});

describe("USER_ROLE_OPTIONS", () => {
    it("lists every role with its label", () => {
        expect(USER_ROLE_OPTIONS).toEqual([
            { value: USER_ROLES.CUSTOMER, label: "Cliente" },
            { value: USER_ROLES.MANAGER, label: "Gestor de hotel" },
            { value: USER_ROLES.ADMIN, label: "Administrador" },
        ]);
    });
});
