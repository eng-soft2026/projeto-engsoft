import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { REVIEW_REPORT_STATUSES } from "../../../src/constants/review.js";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import { AdminReviewReportList } from "../../../src/modules/reviews/components/admin-review-report-list.jsx";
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

const PENDING_REPORT = Object.freeze({
    id: "report-1",
    reviewId: "review-1",
    reason: "Linguagem ofensiva",
    status: REVIEW_REPORT_STATUSES.PENDING,
    createdAt: CREATED_AT,
    reviewedAt: null,
    reviewedByUserId: null,
    reportedBy: { id: "manager-1", name: "Bruno Gestor" },
    review: {
        id: "review-1",
        overallScore: 1,
        comment: "Comentário denunciado",
        isHidden: false,
        createdAt: CREATED_AT,
        hotel: { id: "hotel-1", name: "Hotel Mar Azul" },
    },
});

const ACCEPTED_REPORT = Object.freeze({
    ...PENDING_REPORT,
    id: "report-2",
    status: REVIEW_REPORT_STATUSES.ACCEPTED,
    reviewedAt: new Date("2026-11-22T15:00:00.000Z"),
    reviewedByUserId: "admin-1",
    review: {
        ...PENDING_REPORT.review,
        isHidden: true,
        comment: "",
        hotel: { id: "hotel-2", name: "Pousada Serra" },
    },
});

function renderList(items, overrides = {}) {
    return renderWithUser(
        <AdminReviewReportList
            items={items}
            status={REVIEW_REPORT_STATUSES.PENDING}
            page={1}
            pageSize={20}
            total={items.length}
            {...overrides}
        />,
    );
}

function getReportItem(hotelName) {
    return screen.getByText(hotelName).closest("li");
}

async function openDialog(user, buttonName, dialogName) {
    await user.click(
        within(getReportItem("Hotel Mar Azul")).getByRole("button", {
            name: buttonName,
        }),
    );
    return screen.getByRole("dialog", { name: dialogName });
}

describe("AdminReviewReportList", () => {
    afterEach(() => {
        vi.clearAllMocks();
    });

    it("shows the empty state without reports", () => {
        renderList([]);

        expect(
            screen.getByText("Nenhuma denúncia encontrada"),
        ).toBeInTheDocument();
    });

    it("shows the report, the reported review and the actions of a pending report", () => {
        renderList([PENDING_REPORT]);

        const item = within(getReportItem("Hotel Mar Azul"));
        expect(item.getByText("Pendente")).toBeInTheDocument();
        expect(
            item.getByText(/Denunciada por Bruno Gestor/),
        ).toBeInTheDocument();
        expect(item.getByText("Linguagem ofensiva")).toBeInTheDocument();
        expect(item.getByText("Nota 1/5")).toBeInTheDocument();
        expect(item.getByText("Comentário denunciado")).toBeInTheDocument();
        expect(
            item.getByRole("link", { name: "Ver página pública do hotel" }),
        ).toHaveAttribute("href", "/hotels/hotel-1");
        expect(
            item.getByRole("button", { name: "Ocultar avaliação" }),
        ).toBeEnabled();
        expect(
            item.getByRole("button", { name: "Manter avaliação" }),
        ).toBeEnabled();
    });

    it("shows a resolved report without actions", () => {
        renderList([ACCEPTED_REPORT], {
            status: REVIEW_REPORT_STATUSES.ACCEPTED,
        });

        const item = within(getReportItem("Pousada Serra"));
        expect(item.getByText("Aceita (avaliação oculta)")).toBeInTheDocument();
        expect(item.getByText("Oculta")).toBeInTheDocument();
        expect(item.getByText("Sem comentário.")).toBeInTheDocument();
        expect(item.getByText(/Decidida em/)).toBeInTheDocument();
        expect(item.queryByRole("button")).not.toBeInTheDocument();
    });

    it("requires a reason before deciding", async () => {
        const { user } = renderList([PENDING_REPORT]);

        const dialog = await openDialog(
            user,
            "Ocultar avaliação",
            "Ocultar a avaliação?",
        );
        const confirmButton = within(dialog).getByRole("button", {
            name: "Ocultar avaliação",
        });

        expect(confirmButton).toBeDisabled();
        await user.type(within(dialog).getByLabelText(/Motivo/), "   ");
        expect(confirmButton).toBeDisabled();
        await user.click(confirmButton);
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("hides the review with the reason and reloads the list", async () => {
        apiFetch.mockResolvedValue({ report: ACCEPTED_REPORT });
        const { user } = renderList([PENDING_REPORT]);

        const dialog = await openDialog(
            user,
            "Ocultar avaliação",
            "Ocultar a avaliação?",
        );
        await user.type(
            within(dialog).getByLabelText(/Motivo/),
            "Viola as regras",
        );
        await user.click(
            within(dialog).getByRole("button", { name: "Ocultar avaliação" }),
        );

        await waitFor(() => expect(router.refresh).toHaveBeenCalled());
        expect(apiFetch).toHaveBeenCalledWith(
            "/api/admin/review-reports/report-1/accept",
            { method: "POST", body: { reason: "Viola as regras" } },
        );
        expect(toast.success).toHaveBeenCalledWith("Avaliação ocultada.");
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("keeps the review by rejecting the report", async () => {
        apiFetch.mockResolvedValue({ report: PENDING_REPORT });
        const { user } = renderList([PENDING_REPORT]);

        const dialog = await openDialog(
            user,
            "Manter avaliação",
            "Manter a avaliação?",
        );
        await user.type(
            within(dialog).getByLabelText(/Motivo/),
            "Crítica legítima",
        );
        await user.click(
            within(dialog).getByRole("button", { name: "Manter avaliação" }),
        );

        await waitFor(() => expect(router.refresh).toHaveBeenCalled());
        expect(apiFetch).toHaveBeenCalledWith(
            "/api/admin/review-reports/report-1/reject",
            { method: "POST", body: { reason: "Crítica legítima" } },
        );
        expect(toast.success).toHaveBeenCalledWith(
            "Denúncia rejeitada. A avaliação foi mantida.",
        );
    });

    it("shows the API error and keeps the dialog open", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                status: 409,
                code: ERROR_CODES.REVIEW_REPORT_ALREADY_RESOLVED,
                message: "Esta denúncia já foi resolvida.",
            }),
        );
        const { user } = renderList([PENDING_REPORT]);

        const dialog = await openDialog(
            user,
            "Manter avaliação",
            "Manter a avaliação?",
        );
        await user.type(within(dialog).getByLabelText(/Motivo/), "Motivo");
        await user.click(
            within(dialog).getByRole("button", { name: "Manter avaliação" }),
        );

        expect(
            await within(dialog).findByText("Esta denúncia já foi resolvida."),
        ).toBeInTheDocument();
        expect(router.refresh).not.toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();
    });
});
