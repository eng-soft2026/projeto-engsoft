import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { AvailabilityBlocksPanel } from "../../../src/modules/availability/components/availability-blocks-panel.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

const { router } = vi.hoisted(() => ({
    router: { replace: vi.fn(), push: vi.fn(), refresh: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({
    toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const TODAY = "2026-12-10";

const ROOMS = Object.freeze([
    { id: "room-1", number: "101" },
    { id: "room-2", number: "102" },
]);

const UNIT_BLOCK = Object.freeze({
    id: "block-1",
    unitId: "unit-1",
    startDate: "2026-12-20",
    endDate: "2026-12-22",
    reason: "Reforma da piscina",
});

const PAST_ROOM_BLOCK = Object.freeze({
    id: "block-2",
    roomId: "room-2",
    startDate: "2026-12-01",
    endDate: "2026-12-05",
    reason: "Pintura",
});

function renderPanel({
    blocks = [UNIT_BLOCK, PAST_ROOM_BLOCK],
    canOperate = true,
    selectedRoomId,
} = {}) {
    return renderWithUser(
        <AvailabilityBlocksPanel
            unitId="unit-1"
            rooms={ROOMS}
            blocks={blocks}
            today={TODAY}
            canOperate={canOperate}
            selectedRoomId={selectedRoomId}
        />,
    );
}

async function fillBlock(user, { startDate, endDate, reason }) {
    await user.type(screen.getByLabelText(/^Data inicial/), startDate);
    await user.type(screen.getByLabelText(/^Data final/), endDate);
    await user.type(screen.getByLabelText(/^Motivo/), reason);
}

describe("AvailabilityBlocksPanel", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("lists the blocks with target, period and reason", () => {
        renderPanel();

        expect(
            screen.getByText("Unidade inteira: 20/12/2026 até 22/12/2026"),
        ).toBeInTheDocument();
        expect(screen.getByText("Reforma da piscina")).toBeInTheDocument();
        expect(
            screen.getByText("Quarto 102: 01/12/2026 até 05/12/2026"),
        ).toBeInTheDocument();
        expect(screen.getByText("Encerrado")).toBeInTheDocument();
    });

    it("offers removal only for blocks that have not ended", () => {
        renderPanel();

        expect(
            screen.getByRole("button", {
                name: "Remover bloqueio Unidade inteira 20/12/2026 até 22/12/2026",
            }),
        ).toBeInTheDocument();
        expect(
            screen.getAllByRole("button", { name: /^Remover/ }),
        ).toHaveLength(1);
    });

    it("shows an empty state and no actions when the hotel cannot operate", () => {
        renderPanel({ blocks: [], canOperate: false });

        expect(
            screen.getByText("Nenhum bloqueio neste mês"),
        ).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
        expect(screen.queryByText("Novo bloqueio")).not.toBeInTheDocument();
    });

    it("creates a unit block and shows the future reservations warning", async () => {
        apiFetch.mockResolvedValue({
            ...UNIT_BLOCK,
            warnings: [
                {
                    code: "FUTURE_RESERVATIONS",
                    count: 2,
                    message:
                        "Há 2 reserva(s) futura(s) fora do período bloqueado.",
                },
            ],
        });
        const { user } = renderPanel({ blocks: [] });

        await fillBlock(user, {
            startDate: "2026-12-20",
            endDate: "2026-12-22",
            reason: "Reforma da piscina",
        });
        await user.click(
            screen.getByRole("button", { name: "Criar bloqueio" }),
        );

        await waitFor(() =>
            expect(apiFetch).toHaveBeenCalledWith("/api/units/unit-1/blocks", {
                method: "POST",
                body: {
                    startDate: "2026-12-20",
                    endDate: "2026-12-22",
                    reason: "Reforma da piscina",
                },
            }),
        );
        expect(toast.success).toHaveBeenCalledWith("Bloqueio criado.");
        expect(toast.warning).toHaveBeenCalledWith(
            "Há 2 reserva(s) futura(s) fora do período bloqueado.",
        );
        expect(router.refresh).toHaveBeenCalled();
    });

    it("creates a room block for the room chosen in the form", async () => {
        apiFetch.mockResolvedValue({ ...PAST_ROOM_BLOCK, warnings: [] });
        const { user } = renderPanel({ blocks: [] });

        await user.selectOptions(screen.getByLabelText(/^Bloquear/), "room-2");
        await fillBlock(user, {
            startDate: "2026-12-15",
            endDate: "2026-12-16",
            reason: "Pintura",
        });
        await user.click(
            screen.getByRole("button", { name: "Criar bloqueio" }),
        );

        await waitFor(() =>
            expect(apiFetch).toHaveBeenCalledWith(
                "/api/rooms/room-2/blocks",
                expect.objectContaining({ method: "POST" }),
            ),
        );
        expect(toast.warning).not.toHaveBeenCalled();
    });

    it("starts the form on the room selected in the calendar", () => {
        renderPanel({ blocks: [], selectedRoomId: "room-1" });

        expect(screen.getByLabelText(/^Bloquear/)).toHaveValue("room-1");
    });

    it("refuses an end date that is not after the start date", async () => {
        const { user } = renderPanel({ blocks: [] });

        await fillBlock(user, {
            startDate: "2026-12-20",
            endDate: "2026-12-20",
            reason: "Reforma",
        });
        await user.click(
            screen.getByRole("button", { name: "Criar bloqueio" }),
        );

        expect(
            await screen.findByText(
                "A data final deve ser posterior à inicial.",
            ),
        ).toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("refuses a start date before today and an empty reason", async () => {
        const { user } = renderPanel({ blocks: [] });

        await user.type(screen.getByLabelText(/^Data inicial/), "2026-12-09");
        await user.type(screen.getByLabelText(/^Data final/), "2026-12-12");
        await user.click(
            screen.getByRole("button", { name: "Criar bloqueio" }),
        );

        expect(
            await screen.findByText(
                "A data inicial não pode ser anterior a hoje.",
            ),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Informe o motivo do bloqueio."),
        ).toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("shows the message of a block that conflicts with a reservation", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.BLOCK_CONFLICTS_WITH_RESERVATION,
                message: "",
            }),
        );
        const { user } = renderPanel({ blocks: [] });

        await fillBlock(user, {
            startDate: "2026-12-20",
            endDate: "2026-12-22",
            reason: "Reforma",
        });
        await user.click(
            screen.getByRole("button", { name: "Criar bloqueio" }),
        );

        const message = "Há reservas no período. Cancele-as antes de bloquear.";
        expect(await screen.findByText(message)).toBeInTheDocument();
        expect(toast.error).toHaveBeenCalledWith(message);
        expect(router.refresh).not.toHaveBeenCalled();
    });

    it("highlights the start date when the block overlaps another", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.BLOCK_OVERLAP,
                message: "Já existe um bloqueio nessas datas.",
            }),
        );
        const { user } = renderPanel({ blocks: [] });

        await fillBlock(user, {
            startDate: "2026-12-20",
            endDate: "2026-12-22",
            reason: "Reforma",
        });
        await user.click(
            screen.getByRole("button", { name: "Criar bloqueio" }),
        );

        await waitFor(() =>
            expect(screen.getByLabelText(/^Data inicial/)).toHaveAttribute(
                "aria-invalid",
                "true",
            ),
        );
    });

    it("removes a block after confirmation and reports the outcome", async () => {
        apiFetch.mockResolvedValue({ outcome: "ENDED", block: UNIT_BLOCK });
        const { user } = renderPanel();

        await user.click(
            screen.getByRole("button", {
                name: "Remover bloqueio Unidade inteira 20/12/2026 até 22/12/2026",
            }),
        );
        const dialog = screen.getByRole("dialog");
        await user.click(
            within(dialog).getByRole("button", { name: "Remover" }),
        );

        await waitFor(() =>
            expect(apiFetch).toHaveBeenCalledWith("/api/blocks/block-1", {
                method: "DELETE",
            }),
        );
        expect(toast.success).toHaveBeenCalledWith("Bloqueio encerrado hoje.");
        expect(router.refresh).toHaveBeenCalled();
    });

    it("reports a deleted block and closes the dialog on cancel", async () => {
        apiFetch.mockResolvedValue({ outcome: "DELETED" });
        const { user } = renderPanel();

        await user.click(
            screen.getByRole("button", { name: /^Remover bloqueio/ }),
        );
        await user.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: "Cancelar",
            }),
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();

        await user.click(
            screen.getByRole("button", { name: /^Remover bloqueio/ }),
        );
        await user.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: "Remover",
            }),
        );

        await waitFor(() =>
            expect(toast.success).toHaveBeenCalledWith("Bloqueio excluído."),
        );
    });

    it("shows the error when the removal fails", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.BLOCK_PAST,
                message: "Bloqueios já encerrados não podem ser excluídos.",
            }),
        );
        const { user } = renderPanel();

        await user.click(
            screen.getByRole("button", { name: /^Remover bloqueio/ }),
        );
        await user.click(
            within(screen.getByRole("dialog")).getByRole("button", {
                name: "Remover",
            }),
        );

        await waitFor(() =>
            expect(toast.error).toHaveBeenCalledWith(
                "Bloqueios já encerrados não podem ser excluídos.",
            ),
        );
        expect(router.refresh).not.toHaveBeenCalled();
    });
});
