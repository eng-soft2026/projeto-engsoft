import { screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { CancelRoomButton } from "../../../src/modules/reservations/components/cancel-room-button.jsx";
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

const ROOM = Object.freeze({ id: "reservation-room-1", roomNumber: "101" });
const REFUNDABLE = Object.freeze({
    isPaid: true,
    isRefundable: true,
    refundAmount: "1320.00",
});
const NOT_REFUNDABLE = Object.freeze({
    isPaid: true,
    isRefundable: false,
    refundAmount: null,
});

function renderButton(preview = REFUNDABLE) {
    return renderWithUser(
        <CancelRoomButton
            reservationId="reservation-1"
            room={ROOM}
            preview={preview}
        />,
    );
}

async function openDialog(user) {
    await user.click(screen.getByRole("button", { name: "Cancelar quarto" }));
    return screen.getByRole("dialog");
}

describe("CancelRoomButton", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("shows the refund before confirming (RN039, RN112)", async () => {
        const { user } = renderButton();

        const dialog = await openDialog(user);

        expect(dialog).toHaveTextContent(
            "Você receberá o reembolso integral de R$ 1.320,00.",
        );
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("warns that a late cancellation has no refund (RN077)", async () => {
        const { user } = renderButton(NOT_REFUNDABLE);

        const dialog = await openDialog(user);

        expect(dialog).toHaveTextContent(
            "Faltam menos de 24 horas para o check-in: este cancelamento não tem reembolso.",
        );
    });

    it("says an unpaid room has nothing to refund", async () => {
        const { user } = renderButton({
            isPaid: false,
            isRefundable: false,
            refundAmount: null,
        });

        const dialog = await openDialog(user);

        expect(dialog).toHaveTextContent(
            "Este quarto ainda não foi pago, então não há valor a reembolsar.",
        );
    });

    it("requires a reason before confirming", async () => {
        const { user } = renderButton();
        await openDialog(user);

        const confirm = screen.getAllByRole("button", {
            name: "Cancelar quarto",
        })[1];
        expect(confirm).toBeDisabled();

        await user.type(screen.getByLabelText(/^Motivo/), "   ");
        expect(confirm).toBeDisabled();
    });

    it("cancels the room after confirmation", async () => {
        apiFetch.mockResolvedValue({
            reservation: {},
            cancellation: {
                reservationRoomId: ROOM.id,
                isAlreadyCancelled: false,
                isRefundable: true,
                refundAmount: "1320.00",
            },
        });
        const { user } = renderButton();
        await openDialog(user);

        await user.type(screen.getByLabelText(/^Motivo/), "Mudança de planos");
        await user.click(
            screen.getAllByRole("button", { name: "Cancelar quarto" })[1],
        );

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                "/api/reservations/reservation-1/cancel-room",
                {
                    method: "POST",
                    body: {
                        reservationRoomId: ROOM.id,
                        reason: "Mudança de planos",
                    },
                },
            );
        });
        expect(toast.success).toHaveBeenCalledWith(
            "Quarto cancelado. Reembolso de R$ 1.320,00 solicitado.",
        );
        expect(router.refresh).toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("does nothing when the customer goes back", async () => {
        const { user } = renderButton();
        await openDialog(user);

        await user.click(screen.getByRole("button", { name: "Voltar" }));

        expect(apiFetch).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("shows the server error and reloads the server state", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.RESERVATION_CANNOT_BE_CANCELLED,
            }),
        );
        const { user } = renderButton();
        await openDialog(user);

        await user.type(screen.getByLabelText(/^Motivo/), "Mudança de planos");
        await user.click(
            screen.getAllByRole("button", { name: "Cancelar quarto" })[1],
        );

        await waitFor(() => {
            expect(toast.error).toHaveBeenCalledWith(
                "Esta reserva não pode mais ser cancelada.",
            );
        });
        expect(router.refresh).toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("uses the given description", async () => {
        const { user } = renderWithUser(
            <CancelRoomButton
                reservationId="reservation-1"
                room={ROOM}
                description="O cliente receberá o reembolso integral."
            />,
        );

        const dialog = await openDialog(user);

        expect(dialog).toHaveTextContent(
            "O cliente receberá o reembolso integral.",
        );
    });

    it("cannot be opened when disabled", async () => {
        const { user } = renderWithUser(
            <CancelRoomButton
                reservationId="reservation-1"
                room={ROOM}
                preview={REFUNDABLE}
                isDisabled
            />,
        );

        const button = screen.getByRole("button", { name: "Cancelar quarto" });
        expect(button).toBeDisabled();
        await user.click(button);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
});
