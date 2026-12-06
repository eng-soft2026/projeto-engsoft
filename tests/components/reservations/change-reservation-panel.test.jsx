import { fireEvent, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { ChangeReservationPanel } from "../../../src/modules/reservations/components/change-reservation-panel.jsx";
import { generateCpf } from "../../helpers/factories/user-factory.js";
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

const ROOMS = Object.freeze([
    {
        id: "room-1",
        number: "101",
        roomTypeName: "Standard",
        guests: [{ fullName: "Ana Souza", birthDate: "1990-01-01" }],
    },
]);
const REFUNDS = Object.freeze([
    {
        reservationRoomId: "reservation-room-1",
        roomNumber: "101",
        amount: "1320.00",
    },
]);

function renderPanel() {
    return renderWithUser(
        <ChangeReservationPanel
            reservationId="reservation-1"
            rooms={ROOMS}
            checkIn="2026-12-10"
            checkOut="2026-12-12"
            refunds={REFUNDS}
        />,
    );
}

async function reviewWithCpf(user) {
    await user.type(screen.getByLabelText(/^CPF/), generateCpf());
    await user.click(screen.getByRole("button", { name: "Revisar alteração" }));
}

describe("ChangeReservationPanel", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("keeps the current guests and asks for the CPF again", async () => {
        const { user } = renderPanel();

        await user.click(
            screen.getByRole("button", { name: "Alterar hóspedes" }),
        );
        await user.click(
            screen.getByRole("button", { name: "Revisar alteração" }),
        );

        expect(screen.getByLabelText(/^Nome completo/)).toHaveValue(
            "Ana Souza",
        );
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("changes the guests only after confirmation (RN042)", async () => {
        apiFetch.mockResolvedValue({ reservation: {}, change: {} });
        const { user } = renderPanel();
        await user.click(
            screen.getByRole("button", { name: "Alterar hóspedes" }),
        );

        await reviewWithCpf(user);

        const dialog = await screen.findByRole("dialog");
        expect(dialog).toHaveTextContent(
            "A troca de hóspedes não altera valores nem pagamento.",
        );
        expect(apiFetch).not.toHaveBeenCalled();

        await user.click(
            screen.getByRole("button", { name: "Confirmar alteração" }),
        );

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                "/api/reservations/reservation-1",
                {
                    method: "PATCH",
                    body: {
                        guests: [
                            expect.objectContaining({
                                roomId: "room-1",
                                fullName: "Ana Souza",
                                birthDate: "1990-01-01",
                            }),
                        ],
                    },
                },
            );
        });
        expect(toast.success).toHaveBeenCalledWith("Hóspedes atualizados.");
        expect(router.refresh).toHaveBeenCalled();
    });

    it("shows the refund of a stay change before confirming (RN041, RN043)", async () => {
        apiFetch.mockResolvedValue({ reservation: {}, change: {} });
        const { user } = renderPanel();
        await user.click(screen.getByRole("button", { name: "Alterar datas" }));
        fireEvent.change(screen.getByLabelText(/^Novo check-in/), {
            target: { value: "2026-12-20" },
        });
        fireEvent.change(screen.getByLabelText(/^Novo check-out/), {
            target: { value: "2026-12-22" },
        });

        await reviewWithCpf(user);

        const dialog = await screen.findByRole("dialog");
        expect(dialog).toHaveTextContent(
            "Quarto 101: reembolso de R$ 1.320,00",
        );
        await user.click(
            screen.getByRole("button", { name: "Confirmar alteração" }),
        );

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                "/api/reservations/reservation-1",
                {
                    method: "PATCH",
                    body: expect.objectContaining({
                        checkIn: "2026-12-20",
                        checkOut: "2026-12-22",
                        roomIds: ["room-1"],
                    }),
                },
            );
        });
    });

    it("refuses a check-out before the check-in", async () => {
        const { user } = renderPanel();
        await user.click(screen.getByRole("button", { name: "Alterar datas" }));
        fireEvent.change(screen.getByLabelText(/^Novo check-out/), {
            target: { value: "2026-12-09" },
        });

        await reviewWithCpf(user);

        expect(
            await screen.findByText(
                "A data de check-out deve ser posterior à de check-in.",
            ),
        ).toBeInTheDocument();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("shows the deadline error from the server", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
            }),
        );
        const { user } = renderPanel();
        await user.click(
            screen.getByRole("button", { name: "Alterar hóspedes" }),
        );
        await reviewWithCpf(user);
        await user.click(
            await screen.findByRole("button", { name: "Confirmar alteração" }),
        );

        await waitFor(() => {
            expect(toast.error).toHaveBeenCalledWith(
                "Esta reserva não pode mais ser alterada.",
            );
        });
        expect(router.refresh).not.toHaveBeenCalled();
    });
});
