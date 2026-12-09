import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { JOB_EXECUTION_STATUSES } from "../../../src/constants/job-execution.js";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { JOB_TYPES } from "../../../src/modules/jobs/job-queues.js";
import { AdminJobList } from "../../../src/modules/jobs/components/admin-job-list.jsx";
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

const CREATED_AT = new Date("2026-11-20T15:00:00.000Z");

const DEAD_LETTERED_JOB = Object.freeze({
    id: "11111111-1111-4111-8111-111111111111",
    type: JOB_TYPES.EMAIL_SEND,
    status: JOB_EXECUTION_STATUSES.DEAD_LETTERED,
    attempts: 3,
    lastError: "SMTP indisponível",
    payload: { userId: "user-1", template: "welcome" },
    referenceType: null,
    referenceId: null,
    correlationId: "correlation-1",
    scheduledAt: null,
    executedAt: CREATED_AT,
    createdAt: CREATED_AT,
});
const RETRYING_JOB = Object.freeze({
    ...DEAD_LETTERED_JOB,
    id: "22222222-2222-4222-8222-222222222222",
    type: JOB_TYPES.REFUND_PROCESS,
    status: JOB_EXECUTION_STATUSES.RETRY_SCHEDULED,
    attempts: 1,
    lastError: "Stripe fora do ar",
});

function renderList(items, overrides = {}) {
    return renderWithUser(
        <AdminJobList
            items={items}
            filters={{}}
            page={1}
            pageSize={20}
            total={items.length}
            {...overrides}
        />,
    );
}

function getJobItem(type) {
    return screen.getByText(type).closest("li");
}

async function openRequeueDialog(user) {
    await user.click(
        within(getJobItem(DEAD_LETTERED_JOB.type)).getByRole("button", {
            name: "Reenfileirar",
        }),
    );
    return screen.getByRole("dialog", { name: "Reenfileirar o job?" });
}

async function submitReason(user, dialog, reason) {
    await user.type(within(dialog).getByLabelText(/Motivo/), reason);
    await user.click(
        within(dialog).getByRole("button", { name: "Reenfileirar job" }),
    );
}

describe("AdminJobList", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("shows the empty state without jobs", () => {
        renderList([]);

        expect(
            screen.getByText("Nenhum job com erro encontrado"),
        ).toBeInTheDocument();
    });

    it("shows attempts, last error and status of each job", () => {
        renderList([DEAD_LETTERED_JOB, RETRYING_JOB]);

        const failed = within(getJobItem(DEAD_LETTERED_JOB.type));
        expect(failed.getByText("Falha definitiva")).toBeInTheDocument();
        expect(failed.getByText("Tentativas: 3")).toBeInTheDocument();
        expect(failed.getByText("SMTP indisponível")).toBeInTheDocument();
        expect(
            failed.getByRole("button", { name: "Reenfileirar" }),
        ).toBeEnabled();

        const retrying = within(getJobItem(RETRYING_JOB.type));
        expect(
            retrying.getByText("Aguardando nova tentativa"),
        ).toBeInTheDocument();
        expect(retrying.getByText("Tentativas: 1")).toBeInTheDocument();
        expect(
            retrying.queryByRole("button", { name: "Reenfileirar" }),
        ).not.toBeInTheDocument();
    });

    it("keeps the confirmation disabled until a reason is typed", async () => {
        const { user } = renderList([DEAD_LETTERED_JOB]);

        const dialog = await openRequeueDialog(user);
        const confirmButton = within(dialog).getByRole("button", {
            name: "Reenfileirar job",
        });

        expect(confirmButton).toBeDisabled();
        await user.type(within(dialog).getByLabelText(/Motivo/), "   ");
        expect(confirmButton).toBeDisabled();
        await user.click(confirmButton);
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("requeues with the reason, confirms and reloads the list", async () => {
        apiFetch.mockResolvedValue({ job: DEAD_LETTERED_JOB });
        const { user } = renderList([DEAD_LETTERED_JOB]);

        const dialog = await openRequeueDialog(user);
        await submitReason(user, dialog, "SMTP restabelecido");

        await waitFor(() => expect(router.refresh).toHaveBeenCalled());
        expect(apiFetch).toHaveBeenCalledWith(
            `/api/admin/jobs/${DEAD_LETTERED_JOB.id}/requeue`,
            { method: "POST", body: { reason: "SMTP restabelecido" } },
        );
        expect(toast.success).toHaveBeenCalledWith("Job reenfileirado.");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("shows the API error and keeps the dialog open", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.JOB_NOT_REQUEUEABLE,
                message:
                    "Este job tem dados mascarados e não pode ser reenfileirado.",
            }),
        );
        const { user } = renderList([DEAD_LETTERED_JOB]);

        const dialog = await openRequeueDialog(user);
        await submitReason(user, dialog, "SMTP restabelecido");

        expect(
            await within(dialog).findByText(
                "Este job tem dados mascarados e não pode ser reenfileirado.",
            ),
        ).toBeInTheDocument();
        expect(router.refresh).not.toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();
    });

    it("handles a 403 with the permission message and reloads the page", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 403,
                code: ERROR_CODES.FORBIDDEN,
                message: "Você não tem permissão para acessar este recurso.",
            }),
        );
        const { user } = renderList([DEAD_LETTERED_JOB]);

        const dialog = await openRequeueDialog(user);
        await submitReason(user, dialog, "SMTP restabelecido");

        expect(
            await within(dialog).findByText(
                "Você não tem permissão para reenfileirar jobs. Somente administradores podem fazer isso.",
            ),
        ).toBeInTheDocument();
        expect(router.refresh).toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();
    });
});
