import { screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import {
    STAY_OUTCOME_ACTIONS,
    StayOutcomeButton,
} from "../../../src/modules/reservations/components/stay-outcome-button.jsx";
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

function renderButton(action = STAY_OUTCOME_ACTIONS.NO_SHOW, isDisabled) {
    return renderWithUser(
        <StayOutcomeButton
            reservationId="reservation-1"
            action={action}
            isDisabled={isDisabled}
        />,
    );
}

async function confirmAction(user, label) {
    await user.click(screen.getByRole("button", { name: label }));
    await user.click(screen.getAllByRole("button", { name: label })[1]);
}

describe("StayOutcomeButton", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("asks for confirmation before marking the no-show", async () => {
        const { user } = renderButton();

        await user.click(
            screen.getByRole("button", { name: "Registrar no-show" }),
        );

        expect(screen.getByRole("dialog")).toHaveTextContent(
            "Os quartos confirmados serão marcados como no-show.",
        );
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("does nothing when the manager goes back", async () => {
        const { user } = renderButton();

        await user.click(
            screen.getByRole("button", { name: "Registrar no-show" }),
        );
        await user.click(screen.getByRole("button", { name: "Voltar" }));

        expect(apiFetch).not.toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it.each([
        [STAY_OUTCOME_ACTIONS.NO_SHOW, "no-show", "No-show registrado."],
        [STAY_OUTCOME_ACTIONS.COMPLETE, "complete", "Estadia concluída."],
    ])(
        "posts the %s action after confirmation",
        async (action, path, message) => {
            apiFetch.mockResolvedValue({ reservation: {} });
            const { user } = renderButton(action);

            await confirmAction(user, action.label);

            await waitFor(() => {
                expect(apiFetch).toHaveBeenCalledWith(
                    `/api/reservations/reservation-1/${path}`,
                    { method: "POST" },
                );
            });
            expect(toast.success).toHaveBeenCalledWith(message);
            expect(router.refresh).toHaveBeenCalled();
        },
    );

    it("shows the server error and reloads the server state", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.INVALID_RESERVATION_STATUS,
                message:
                    "O no-show só pode ser registrado a partir do horário de check-in.",
            }),
        );
        const { user } = renderButton();

        await confirmAction(user, "Registrar no-show");

        await waitFor(() => {
            expect(toast.error).toHaveBeenCalled();
        });
        expect(toast.success).not.toHaveBeenCalled();
        expect(router.refresh).toHaveBeenCalled();
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("cannot be opened when disabled", async () => {
        const { user } = renderButton(STAY_OUTCOME_ACTIONS.COMPLETE, true);

        const button = screen.getByRole("button", { name: "Concluir estadia" });
        expect(button).toBeDisabled();
        await user.click(button);
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
});
