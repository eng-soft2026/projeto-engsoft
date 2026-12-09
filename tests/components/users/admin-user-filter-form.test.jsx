import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { AdminUserFilterForm } from "../../../src/modules/users/components/admin-user-filter-form.jsx";

describe("AdminUserFilterForm", () => {
    it("starts empty", () => {
        render(<AdminUserFilterForm />);

        expect(
            screen.getByRole("form", { name: "Filtrar usuários" }),
        ).toHaveAttribute("action", "/admin/users");
        expect(screen.getByLabelText("Buscar por nome ou e-mail")).toHaveValue(
            "",
        );
        expect(screen.getByLabelText("Papel")).toHaveValue("");
    });

    it("keeps the selected filters", () => {
        render(
            <AdminUserFilterForm
                filters={{ q: "bruno", role: USER_ROLES.MANAGER }}
            />,
        );

        expect(screen.getByLabelText("Buscar por nome ou e-mail")).toHaveValue(
            "bruno",
        );
        expect(screen.getByLabelText("Papel")).toHaveValue(USER_ROLES.MANAGER);
    });
});
