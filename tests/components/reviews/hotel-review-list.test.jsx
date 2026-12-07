import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { ApiError } from "../../../src/lib/api-client.js";
import { HotelReviewList } from "../../../src/modules/reviews/components/hotel-review-list.jsx";
import { reviewMediaUploader } from "../../../src/modules/reviews/review-media-upload.js";
import { renderWithUser } from "../../helpers/render.jsx";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../../../src/modules/reviews/review-media-upload.js", () => ({
    reviewMediaUploader: {
        attachToReview: vi.fn(),
        postComment: vi.fn(),
    },
}));

const HOTEL_ID = "5b0c2a9e-4f1d-4c3a-9b8e-1f2d3c4b5a69";
const HOTEL_NAME = "Pousada Serra Azul";
const LIMITS = Object.freeze({
    maxImageBytes: 1024 * 1024,
    maxVideoBytes: 2048 * 1024,
    maxReviewVideoSeconds: 10,
});
const SUMMARY = Object.freeze({
    average: 4.9,
    count: 12,
    criteria: {
        cleanliness: 4.9,
        location: 5,
        service: 4.8,
        comfort: 4.9,
        valueForMoney: null,
    },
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
        overallScore: 5,
        scores: {
            cleanliness: 5,
            location: 4,
            service: 5,
            comfort: 4,
            valueForMoney: 3,
        },
        comment: "Quarto impecável e café colonial excelente.",
        createdAt: "2027-03-20T12:00:00.000Z",
        authorName: "Mariana S.",
        roomTypeName: "Standard",
        stayCheckOut: "2026-10-12",
        isOwn: false,
        media: [buildMedia("media-1", "IMAGE"), buildMedia("media-2", "VIDEO")],
        reply: {
            content: "Obrigado, Mariana!",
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

function buildPage(items, { total = items.length, page = 1 } = {}) {
    return { items, summary: SUMMARY, page, pageSize: 5, total };
}

function renderList(initialReviews, fetchApi = vi.fn()) {
    const rendered = renderWithUser(
        <HotelReviewList
            hotelId={HOTEL_ID}
            hotelName={HOTEL_NAME}
            initialReviews={initialReviews}
            mediaLimits={LIMITS}
            fetchApi={fetchApi}
        />,
    );
    return { ...rendered, fetchApi };
}

describe("HotelReviewList", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("shows an empty state without reviews", () => {
        renderList({ ...buildPage([]), summary: { count: 0 } });

        expect(
            screen.getByRole("heading", { name: "Avaliações de hóspedes" }),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Este hotel ainda não tem avaliações."),
        ).toBeInTheDocument();
        expect(screen.queryByRole("button")).not.toBeInTheDocument();
    });

    it("summarizes the average and each criterion", () => {
        renderList(buildPage([buildReview()]));

        expect(screen.getByText("4,9", { selector: "p" })).toBeInTheDocument();
        expect(screen.getByText("de 5 · 12 avaliações")).toBeInTheDocument();
        const criteria = screen.getByRole("list", {
            name: "Notas por critério",
        });
        const rows = within(criteria).getAllByRole("listitem");
        expect(rows.map((row) => row.textContent)).toEqual([
            "Limpeza4,9",
            "Localização5,0",
            "Atendimento4,8",
            "Conforto4,9",
            "Custo-benefício–",
        ]);
    });

    it("shows author, stay month, score, comment, media, reply and author comments", () => {
        renderList(buildPage([buildReview()]));

        const review = screen.getByRole("article", {
            name: "Avaliação de Mariana S.",
        });
        expect(within(review).getByText("M")).toBeInTheDocument();
        expect(
            within(review).getByText("Hospedou-se em out. 2026"),
        ).toBeInTheDocument();
        expect(
            within(review).getByRole("img", { name: "Nota 5 de 5" }),
        ).toBeInTheDocument();
        expect(
            within(review).getByText(
                "Quarto impecável e café colonial excelente.",
            ),
        ).toBeInTheDocument();
        expect(
            within(review).getByRole("img", { name: "Foto 1 da avaliação" }),
        ).toBeInTheDocument();
        expect(
            within(review).getByLabelText("Vídeo 2 da avaliação"),
        ).toHaveAttribute("controls");
        expect(
            within(review).getByText(`Resposta de ${HOTEL_NAME}`),
        ).toBeInTheDocument();
        expect(
            within(review).getByText("Obrigado, Mariana!"),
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
                    authorName: "Rafael T.",
                    reply: null,
                    authorComments: [],
                    media: [],
                }),
            ]),
        );

        const own = screen.getByRole("article", {
            name: "Avaliação de Mariana S.",
        });
        const other = screen.getByRole("article", {
            name: "Avaliação de Rafael T.",
        });
        expect(
            within(own).getByRole("button", { name: "Adicionar comentário" }),
        ).toBeInTheDocument();
        expect(within(other).queryByRole("button")).not.toBeInTheDocument();
        expect(
            within(other).queryByText(`Resposta de ${HOTEL_NAME}`),
        ).not.toBeInTheDocument();
    });

    it("adds the published comment below the review", async () => {
        reviewMediaUploader.postComment.mockResolvedValue({
            comment: {
                id: "comment-2",
                reviewId: "review-1",
                authorUserId: "customer-1",
                content: "Fiquei de novo.",
                createdAt: "2027-04-01T12:00:00.000Z",
                media: [],
            },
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
        const comments = screen.getByRole("list", {
            name: "Comentários do autor",
        });
        expect(
            await within(comments).findByText("Fiquei de novo."),
        ).toBeInTheDocument();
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

    it("loads the next reviews from the public route", async () => {
        const fetchApi = vi.fn().mockResolvedValue(
            buildPage(
                [
                    buildReview({
                        id: "review-2",
                        authorName: "Rafael T.",
                    }),
                    buildReview({ id: "review-1" }),
                ],
                { total: 7, page: 2 },
            ),
        );
        const { user } = renderList(
            buildPage([buildReview()], { total: 7 }),
            fetchApi,
        );

        await user.click(
            screen.getByRole("button", { name: "Ver todas as 7 avaliações" }),
        );

        expect(fetchApi).toHaveBeenCalledWith(
            `/api/public/hotels/${HOTEL_ID}/reviews?page=2&pageSize=5`,
        );
        expect(
            await screen.findByRole("article", {
                name: "Avaliação de Rafael T.",
            }),
        ).toBeInTheDocument();
        expect(screen.getAllByRole("article")).toHaveLength(2);
        expect(
            screen.getByRole("button", { name: "Ver mais avaliações" }),
        ).toBeInTheDocument();
    });

    it("hides the button once every review is shown", () => {
        renderList(buildPage([buildReview()], { total: 1 }));

        expect(
            screen.queryByRole("button", { name: /Ver todas/ }),
        ).not.toBeInTheDocument();
    });

    it("shows the error when loading more fails", async () => {
        const fetchApi = vi.fn().mockRejectedValue(
            new ApiError({
                code: "HOTEL_NOT_FOUND",
                message: "Hotel não encontrado.",
                status: 404,
            }),
        );
        const { user } = renderList(
            buildPage([buildReview()], { total: 7 }),
            fetchApi,
        );

        await user.click(
            screen.getByRole("button", { name: "Ver todas as 7 avaliações" }),
        );

        await waitFor(() =>
            expect(screen.getByRole("alert")).toBeInTheDocument(),
        );
        expect(screen.getAllByRole("article")).toHaveLength(1);
    });
});
