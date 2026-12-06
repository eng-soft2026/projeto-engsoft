import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Drawer } from "../../../src/components/ui/drawer.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

function renderDrawer(props = {}) {
    const onClose = vi.fn();
    const result = renderWithUser(
        <Drawer isOpen title="Filtros" onClose={onClose} {...props}>
            <button type="button">Aplicar</button>
        </Drawer>,
    );
    return { ...result, onClose };
}

describe("Drawer", () => {
    it("renders nothing while closed", () => {
        renderDrawer({ isOpen: false });

        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("opens a labelled modal dialog with the focus inside", () => {
        renderDrawer();

        const dialog = screen.getByRole("dialog", { name: "Filtros" });
        expect(dialog).toHaveAttribute("aria-modal", "true");
        expect(screen.getByRole("button", { name: "Fechar" })).toHaveFocus();
    });

    it("keeps the focus inside with Tab", async () => {
        const { user } = renderDrawer();

        await user.tab();
        expect(screen.getByRole("button", { name: "Aplicar" })).toHaveFocus();
        await user.tab();
        expect(screen.getByRole("button", { name: "Fechar" })).toHaveFocus();
    });

    it.each([
        ["Escape", (user) => user.keyboard("{Escape}")],
        [
            "the close button",
            (user) =>
                user.click(screen.getByRole("button", { name: "Fechar" })),
        ],
        [
            "the backdrop",
            (user) => user.click(screen.getByTestId("drawer-backdrop")),
        ],
    ])("closes with %s", async (_, close) => {
        const { user, onClose } = renderDrawer();

        await close(user);

        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
