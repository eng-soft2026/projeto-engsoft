import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { HotelReviewList } from "../../../src/modules/reviews/components/hotel-review-list.jsx";
import { reviewMediaUploader } from "../../../src/modules/reviews/review-media-upload.js";
import { renderWithUser } from "../../helpers/render.jsx";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/modules/reviews/review-media-upload.js", () => ({
    reviewMediaUploader: {
        attachToReview: vi.fn(),
        postComment: vi.fn(),
    },
}));

const LIMITS = Object.freeze({
    maxImageBytes: 1024 * 1024,
    maxVideoBytes: 2048 * 1024,
    maxReviewVideoSeconds: 10,
});

function buildMedia(id, type) {
    return {
        id,
        reviewId: "review-1",
        type,
        url: `https://res.cloudinary.com/demo/${id}`,
        format: type === "VIDEO" ? "mp4" : "jpg",
        bytes: 1024,
        width: 800,
        height: 600,
        durationSeconds: type === "VIDEO" ? "8.00" : null,
        createdAt: "2027-03-20T12:00:00.000Z",
    };
}

function buildReview(overrides = {}) {
    return {
        id: "review-1",
        overallScore: 4,
        scores: {
            cleanliness: 5,
            location: 4,
            service: 5,
            comfort: 4,
            valueForMoney: 3,
        },
        comment: "Quarto limpo e equipe atenciosa.",
        createdAt: "2027-03-20T12:00:00.000Z",
        authorFirstName: "Ana",
        roomTypeName: "Standard",
        isOwn: false,
        media: [buildMedia("media-1", "IMAGE"), buildMedia("media-2", "VIDEO")],
        reply: {
            content: "Obrigado pela visita!",
            createdAt: "2027-03-22T12:00:00.000Z",
        },
        authorComments: [
            {
                id: "comment-1",
                content: "Voltei e continuou ótimo.",
                createdAt: "2027-03-21T12:00:00.000Z",
                media: [buildMedia("media-3", "IMAGE")],
            },
        ],
        ...overrides,
    };
}

function buildPage(items, total = items.length) {
    return { items, page: 1, pageSize: 10, total };
}

function renderList(reviews) {
    return renderWithUser(
        <HotelReviewList
            reviews={reviews}
            mediaLimits={LIMITS}
            buildPageHref={(page) => `/hotels/h?reviewsPage=${page}`}
        />,
    );
}

describe("HotelReviewList", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("shows an empty state without reviews", () => {
        render(
            <HotelReviewList
                reviews={buildPage([])}
                mediaLimits={LIMITS}
                buildPageHref={() => "/"}
            />,
        );

        expect(
            screen.getByText("Este hotel ainda não tem avaliações."),
        ).toBeInTheDocument();
        expect(screen.getByText("0 avaliações")).toBeInTheDocument();
    });

    it("shows scores, comment, media, manager reply and author comments", () => {
        renderList(buildPage([buildReview()]));

        const review = screen.getByRole("article", {
            name: "Avaliação de Ana",
        });
        expect(
            within(review).getAllByRole("img", { name: "Nota 4 de 5" }),
        ).toHaveLength(3);
        expect(
            within(review).getAllByRole("img", { name: "Nota 5 de 5" }),
        ).toHaveLength(2);
        expect(within(review).getByText("Limpeza")).toBeInTheDocument();
        expect(within(review).getByText("Custo-benefício")).toBeInTheDocument();
        expect(
            within(review).getByText("Quarto limpo e equipe atenciosa."),
        ).toBeInTheDocument();
        expect(
            within(review).getByRole("img", { name: "Foto 1 da avaliação" }),
        ).toBeInTheDocument();
        expect(
            within(review).getByLabelText("Vídeo 2 da avaliação"),
        ).toHaveAttribute("controls");
        expect(
            within(review).getByText("Resposta do hotel"),
        ).toBeInTheDocument();
        expect(
            within(review).getByText("Obrigado pela visita!"),
        ).toBeInTheDocument();
        const comments = within(review).getByRole("list", {
            name: "Comentários do autor",
        });
        expect(
            within(comments).getByText("Voltei e continuou ótimo."),
        ).toBeInTheDocument();
        expect(
            within(comments).getByRole("img", {
                name: "Foto 1 do comentário",
            }),
        ).toBeInTheDocument();
    });

    it("has no edit action on the original review", () => {
        renderList(buildPage([buildReview({ isOwn: true })]));

        expect(
            screen.queryByRole("button", { name: /editar/i }),
        ).not.toBeInTheDocument();
        expect(screen.queryByText(/editar/i)).not.toBeInTheDocument();
    });

    it("offers a follow-up comment only to the author", () => {
        renderList(
            buildPage([
                buildReview({ id: "review-1", isOwn: true }),
                buildReview({
                    id: "review-2",
                    authorFirstName: "Bruno",
                    reply: null,
                    authorComments: [],
                    media: [],
                }),
            ]),
        );

        const own = screen.getByRole("article", { name: "Avaliação de Ana" });
        const other = screen.getByRole("article", {
            name: "Avaliação de Bruno",
        });
        expect(
            within(own).getByRole("button", { name: "Adicionar comentário" }),
        ).toBeInTheDocument();
        expect(within(other).queryByRole("button")).not.toBeInTheDocument();
        expect(
            within(other).queryByText("Resposta do hotel"),
        ).not.toBeInTheDocument();
    });

    it("publishes the author's comment", async () => {
        reviewMediaUploader.postComment.mockResolvedValue({
            comment: { id: "comment-2" },
        });
        const { user } = renderList(buildPage([buildReview({ isOwn: true })]));

        await user.click(
            screen.getByRole("button", { name: "Adicionar comentário" }),
        );
        await user.type(
            screen.getByRole("textbox", { name: /Comentário/ }),
            "Fiquei de novo.",
        );
        await user.click(
            screen.getByRole("button", { name: "Publicar comentário" }),
        );

        expect(reviewMediaUploader.postComment).toHaveBeenCalledWith(
            "review-1",
            "Fiquei de novo.",
            [],
        );
        expect(toast.success).toHaveBeenCalledWith("Comentário publicado.");
        expect(refresh).toHaveBeenCalled();
    });

    it("refuses an empty comment", async () => {
        const { user } = renderList(buildPage([buildReview({ isOwn: true })]));

        await user.click(
            screen.getByRole("button", { name: "Adicionar comentário" }),
        );
        await user.click(
            screen.getByRole("button", { name: "Publicar comentário" }),
        );

        expect(
            await screen.findByText("Informe o texto do comentário."),
        ).toBeInTheDocument();
        expect(reviewMediaUploader.postComment).not.toHaveBeenCalled();
    });

    it("paginates the reviews", () => {
        renderList(buildPage([buildReview()], 25));

        expect(screen.getByText("25 avaliações")).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Próxima página" }),
        ).toHaveAttribute("href", "/hotels/h?reviewsPage=2");
    });
});
