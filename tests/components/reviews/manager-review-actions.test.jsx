import { render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import {
    ManagerReviewActions,
    ManagerReviewBadges,
    validateReportReason,
} from "../../../src/modules/reviews/components/manager-review-actions.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const REVIEW_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

function buildReview(overrides = {}) {
    return {
        id: REVIEW_ID,
        authorName: "Ana S.",
        reply: null,
        myReport: null,
        isHidden: false,
        ...overrides,
    };
}

describe("validateReportReason", () => {
    it("requires a reason up to 1000 characters", () => {
        expect(validateReportReason("")).toBe("Informe o motivo da denúncia.");
        expect(validateReportReason("   ")).toBe(
            "Informe o motivo da denúncia.",
        );
        expect(validateReportReason("x".repeat(1001))).toBe(
            "O motivo deve ter no máximo 1000 caracteres.",
        );
        expect(validateReportReason("Conteúdo ofensivo.")).toBeNull();
    });
});

describe("ManagerReviewActions · reply", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ reply: { id: "reply-1" } });
    });

    it("replies with text only, without any media field", async () => {
        const { user, container } = renderWithUser(
            <ManagerReviewActions review={buildReview()} />,
        );

        await user.click(screen.getByRole("button", { name: "Responder" }));
        const form = screen.getByRole("form", { name: "Responder avaliação" });
        expect(container.querySelector('input[type="file"]')).toBeNull();
        expect(within(form).getAllByRole("textbox")).toHaveLength(1);

        await user.type(
            within(form).getByRole("textbox", { name: /Resposta pública/ }),
            "Obrigado pela visita!",
        );
        await user.click(
            within(form).getByRole("button", { name: "Publicar resposta" }),
        );

        await waitFor(() => expect(refresh).toHaveBeenCalled());
        expect(apiFetch).toHaveBeenCalledWith(
            `/api/reviews/${REVIEW_ID}/replies`,
            { method: "POST", body: { content: "Obrigado pela visita!" } },
        );
        expect(toast.success).toHaveBeenCalledWith("Resposta publicada.");
        expect(
            screen.queryByRole("form", { name: "Responder avaliação" }),
        ).not.toBeInTheDocument();
    });

    it("refuses an empty reply", async () => {
        const { user } = renderWithUser(
            <ManagerReviewActions review={buildReview()} />,
        );

        await user.click(screen.getByRole("button", { name: "Responder" }));
        await user.click(
            screen.getByRole("button", { name: "Publicar resposta" }),
        );

        expect(
            await screen.findByText("Informe o texto da resposta."),
        ).toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();
    });

    it("offers no reply when the review already has one", () => {
        render(
            <ManagerReviewActions
                review={buildReview({
                    reply: { content: "Obrigado!", createdAt: "x" },
                })}
            />,
        );

        expect(
            screen.queryByRole("button", { name: "Responder" }),
        ).not.toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Denunciar" }),
        ).toBeInTheDocument();
    });

    it("shows the conflict and reloads when another manager replied first", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                code: "REVIEW_REPLY_ALREADY_EXISTS",
                message: "Esta avaliação já tem uma resposta do hotel.",
                status: 409,
            }),
        );
        const { user } = renderWithUser(
            <ManagerReviewActions review={buildReview()} />,
        );

        await user.click(screen.getByRole("button", { name: "Responder" }));
        await user.type(
            screen.getByRole("textbox", { name: /Resposta pública/ }),
            "Obrigado!",
        );
        await user.click(
            screen.getByRole("button", { name: "Publicar resposta" }),
        );

        await waitFor(() => expect(refresh).toHaveBeenCalled());
        expect(toast.error).toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();
    });

    it("cancels the reply", async () => {
        const { user } = renderWithUser(
            <ManagerReviewActions review={buildReview()} />,
        );

        await user.click(screen.getByRole("button", { name: "Responder" }));
        await user.click(screen.getByRole("button", { name: "Cancelar" }));

        expect(
            screen.getByRole("button", { name: "Responder" }),
        ).toBeInTheDocument();
    });
});

describe("ManagerReviewActions · report", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ report: { id: "report-1" } });
    });

    async function openReport(user) {
        await user.click(screen.getByRole("button", { name: "Denunciar" }));
        return screen.getByRole("dialog", { name: "Denunciar avaliação" });
    }

    it("reports with a reason", async () => {
        const { user } = renderWithUser(
            <ManagerReviewActions review={buildReview()} />,
        );
        const dialog = await openReport(user);
        const confirm = within(dialog).getByRole("button", {
            name: "Enviar denúncia",
        });
        expect(confirm).toBeDisabled();

        await user.type(
            within(dialog).getByRole("textbox", { name: /Motivo/ }),
            "Conteúdo ofensivo.",
        );
        await user.click(confirm);

        await waitFor(() => expect(refresh).toHaveBeenCalled());
        expect(apiFetch).toHaveBeenCalledWith(
            `/api/reviews/${REVIEW_ID}/report`,
            { method: "POST", body: { reason: "Conteúdo ofensivo." } },
        );
        expect(toast.success).toHaveBeenCalledWith(
            "Denúncia enviada para análise.",
        );
        expect(
            screen.queryByRole("dialog", { name: "Denunciar avaliação" }),
        ).not.toBeInTheDocument();
    });

    it("shows the duplicate report error and reloads", async () => {
        apiFetch.mockRejectedValue(
            new ApiError({
                code: "REVIEW_REPORT_ALREADY_EXISTS",
                message: "Você já denunciou esta avaliação.",
                status: 409,
            }),
        );
        const { user } = renderWithUser(
            <ManagerReviewActions review={buildReview()} />,
        );
        const dialog = await openReport(user);

        await user.type(
            within(dialog).getByRole("textbox", { name: /Motivo/ }),
            "Ofensiva.",
        );
        await user.click(
            within(dialog).getByRole("button", { name: "Enviar denúncia" }),
        );

        expect(await within(dialog).findByRole("alert")).toHaveTextContent(
            /denunciou/,
        );
        expect(refresh).toHaveBeenCalled();
        expect(toast.success).not.toHaveBeenCalled();
    });

    it("offers no second report once the manager reported", () => {
        render(
            <ManagerReviewActions
                review={buildReview({
                    myReport: {
                        status: "PENDING",
                        reason: "Ofensiva.",
                        createdAt: "2027-03-25T12:00:00.000Z",
                    },
                })}
            />,
        );

        expect(
            screen.queryByRole("button", { name: "Denunciar" }),
        ).not.toBeInTheDocument();
    });

    it("shows nothing when the review has a reply and the manager reported", () => {
        const { container } = render(
            <ManagerReviewActions
                review={buildReview({
                    reply: { content: "Obrigado!", createdAt: "x" },
                    myReport: {
                        status: "REJECTED",
                        reason: "x",
                        createdAt: "x",
                    },
                })}
            />,
        );

        expect(container).toBeEmptyDOMElement();
    });
});

describe("ManagerReviewBadges", () => {
    it("shows the report status and the hidden flag", () => {
        render(
            <ManagerReviewBadges
                review={buildReview({
                    isHidden: true,
                    myReport: {
                        status: "ACCEPTED",
                        reason: "x",
                        createdAt: "x",
                    },
                })}
            />,
        );

        expect(
            screen.getByText("Oculta na página do hotel"),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Denúncia aceita: avaliação oculta"),
        ).toBeInTheDocument();
    });

    it("renders nothing for a visible review without report", () => {
        const { container } = render(
            <ManagerReviewBadges review={buildReview()} />,
        );

        expect(container).toBeEmptyDOMElement();
    });
});
