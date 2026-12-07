import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { AdminUserList } from "../../../src/modules/users/components/admin-user-list.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

const { router } = vi.hoisted(() => ({
    router: { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const ADMIN_ID = "admin-1";
const CREATED_AT = new Date("2026-11-20T15:00:00.000Z");

const ADMIN_USER = Object.freeze({
    id: ADMIN_ID,
    name: "Ana Admin",
    email: "ana@example.com",
    role: USER_ROLES.ADMIN,
    isActive: true,
    createdAt: CREATED_AT,
});
const MANAGER_USER = Object.freeze({
    id: "manager-1",
    name: "Bruno Gestor",
    email: "bruno@example.com",
    role: USER_ROLES.MANAGER,
    isActive: true,
    createdAt: CREATED_AT,
});
const INACTIVE_CUSTOMER = Object.freeze({
    id: "customer-1",
    name: "Carla Cliente",
    email: "carla@example.com",
    role: USER_ROLES.CUSTOMER,
    isActive: false,
    createdAt: CREATED_AT,
});

function renderList(items, overrides = {}) {
    return renderWithUser(
        <AdminUserList
            items={items}
            filters={{}}
            page={1}
            pageSize={20}
            total={items.length}
            currentUserId={ADMIN_ID}
            {...overrides}
        />,
    );
}

function getUserItem(name) {
    return screen.getByText(name).closest("li");
}

async function openDialog(user, itemName, buttonName, dialogName) {
    await user.click(
        within(getUserItem(itemName)).getByRole("button", {
            name: buttonName,
        }),
    );
    return screen.getByRole("dialog", { name: dialogName });
}

describe("AdminUserList", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("shows the empty state without users", () => {
        renderList([]);

        expect(
            screen.getByText("Nenhum usuário encontrado"),
        ).toBeInTheDocument();
    });

    it("shows role, status and the matching action of each user", () => {
        renderList([MANAGER_USER, INACTIVE_CUSTOMER]);

        const manager = within(getUserItem("Bruno Gestor"));
        expect(manager.getByText("bruno@example.com")).toBeInTheDocument();
        expect(manager.getByText("Gestor de hotel")).toBeInTheDocument();
        expect(manager.getByText("Ativo")).toBeInTheDocument();
        expect(manager.getByText("20/11/2026")).toBeInTheDocument();
        expect(
            manager.getByRole("button", { name: "Desativar" }),
        ).toBeEnabled();

        const customer = within(getUserItem("Carla Cliente"));
        expect(customer.getByText("Cliente")).toBeInTheDocument();
        expect(customer.getByText("Inativo")).toBeInTheDocument();
        expect(
            customer.getByRole("button", { name: "Reativar" }),
        ).toBeEnabled();
    });

    it("disables the self deactivation", () => {
        renderList([ADMIN_USER]);

        const item = within(getUserItem("Ana Admin"));
        expect(item.getByText("(você)")).toBeInTheDocument();
        expect(item.getByRole("button", { name: "Desativar" })).toBeDisabled();
        expect(
            item.getByText("Você não pode desativar a sua própria conta."),
        ).toBeInTheDocument();
    });

    it("keeps the confirmation disabled until a reason is typed", async () => {
        const { user } = renderList([MANAGER_USER]);

        const dialog = await openDialog(
            user,
            "Bruno Gestor",
            "Desativar",
            "Desativar o usuário?",
        );
        const confirmButton = within(dialog).getByRole("button", {
            name: "Desativar usuário",
        });

        expect(confirmButton).toBeDisabled();
        await user.type(within(dialog).getByLabelText(/Motivo/), "   ");
        expect(confirmButton).toBeDisabled();
        await user.click(confirmButton);
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("deactivates with the reason, confirms and reloads the list", async () => {
        apiFetch.mockResolvedValue({ ...MANAGER_USER, isActive: false });
        const { user } = renderList([MANAGER_USER]);

        const dialog = await openDialog(
            user,
            "Bruno Gestor",
            "Desativar",
            "Desativar o usuário?",
        );
        await user.type(
            within(dialog).getByLabelText(/Motivo/),
            "Fraude confirmada",
        );
        await user.click(
            within(dialog).getByRole("button", { name: "Desativar usuário" }),
        );

        await waitFor(() => expect(router.refresh).toHaveBeenCalled());
        expect(apiFetch).toHaveBeenCalledWith(
            `/api/admin/users/${MANAGER_USER.id}/deactivate`,
            { method: "POST", body: { reason: "Fraude confirmada" } },
        );
        expect(toast.success).toHaveBeenCalledWith("Usuário desativado.");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("reactivates an inactive user", async () => {
        apiFetch.mockResolvedValue({ ...INACTIVE_CUSTOMER, isActive: true });
        const { user } = renderList([INACTIVE_CUSTOMER]);

        const dialog = await openDialog(
            user,
            "Carla Cliente",
            "Reativar",
            "Reativar o usuário?",
        );
        await user.type(
            within(dialog).getByLabelText(/Motivo/),
            "Conta regularizada",
        );
        await user.click(
            within(dialog).getByRole("button", { name: "Reativar usuário" }),
        );

        await waitFor(() => expect(router.refresh).toHaveBeenCalled());
        expect(apiFetch).toHaveBeenCalledWith(
            `/api/admin/users/${INACTIVE_CUSTOMER.id}/reactivate`,
            { method: "POST", body: { reason: "Conta regularizada" } },
        );
        expect(toast.success).toHaveBeenCalledWith("Usuário reativado.");
    });

    it("shows the API error and keeps the dialog open", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.INVALID_USER_STATUS,
                message:
                    "Esta ação não é permitida no status atual do usuário.",
            }),
        );
        const { user } = renderList([MANAGER_USER]);

        const dialog = await openDialog(
            user,
            "Bruno Gestor",
            "Desativar",
            "Desativar o usuário?",
        );
        await user.type(
            within(dialog).getByLabelText(/Motivo/),
            "Fraude confirmada",
        );
        await user.click(
            within(dialog).getByRole("button", { name: "Desativar usuário" }),
        );

        expect(
            await within(dialog).findByText(
                "Esta ação não é permitida no status atual do usuário.",
            ),
        ).toBeInTheDocument();
        expect(router.refresh).not.toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();
    });
});
