import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { logger } from "../../../src/lib/logger.js";
import {
    MANAGER_REVIEWS_ERROR_MESSAGE,
    ManagerReviewsContent,
    resolveSelectedHotel,
} from "../../../src/modules/reviews/components/manager-reviews-content.jsx";

vi.mock("next/navigation", () => ({
    useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("../../../src/services/hotel-service.js", () => ({
    hotelService: { listManagedHotels: vi.fn() },
}));
vi.mock("../../../src/services/manager-review-service.js", () => ({
    managerReviewService: { listHotelReviews: vi.fn() },
}));

const MANAGER = Object.freeze({ id: "manager-1", role: USER_ROLES.MANAGER });
const HOTEL = Object.freeze({
    id: "11111111-1111-4111-8111-111111111111",
    name: "Pousada Serra Azul",
});
const OTHER_HOTEL = Object.freeze({
    id: "22222222-2222-4222-8222-222222222222",
    name: "Hotel Mar Aberto",
});

function buildReview(overrides = {}) {
    return {
        id: "review-1",
        overallScore: 2,
        scores: {},
        comment: "Barulho a noite toda.",
        createdAt: "2027-03-20T12:00:00.000Z",
        authorName: "Ana S.",
        roomTypeName: "Standard",
        stayCheckOut: "2027-03-15",
        media: [],
        reply: null,
        authorComments: [],
        isHidden: false,
        myReport: null,
        ...overrides,
    };
}

function createServices({
    hotels = [HOTEL, OTHER_HOTEL],
    items = [],
    total,
} = {}) {
    return {
        hotelService: {
            listManagedHotels: vi.fn().mockResolvedValue({ items: hotels }),
        },
        managerReviewService: {
            listHotelReviews: vi.fn().mockResolvedValue({
                items,
                page: 1,
                pageSize: 10,
                total: total ?? items.length,
            }),
        },
    };
}

async function renderContent({ query = { page: 1, pageSize: 10 }, services }) {
    render(
        await ManagerReviewsContent({ manager: MANAGER, query, ...services }),
    );
}

describe("resolveSelectedHotel", () => {
    it("uses the requested hotel or the first one", () => {
        const hotels = [HOTEL, OTHER_HOTEL];

        expect(resolveSelectedHotel(OTHER_HOTEL.id, hotels)).toBe(OTHER_HOTEL);
        expect(resolveSelectedHotel("unknown", hotels)).toBe(HOTEL);
        expect(resolveSelectedHotel(undefined, hotels)).toBe(HOTEL);
    });
});

describe("ManagerReviewsContent", () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("asks to create a hotel when the manager has none", async () => {
        const services = createServices({ hotels: [] });

        await renderContent({ services });

        expect(screen.getByText("Nenhum hotel cadastrado")).toBeInTheDocument();
        expect(
            services.managerReviewService.listHotelReviews,
        ).not.toHaveBeenCalled();
    });

    it("lists the reviews of the first hotel by default", async () => {
        const services = createServices({
            items: [
                buildReview(),
                buildReview({
                    id: "review-2",
                    authorName: "Rafael T.",
                    reply: { content: "Obrigado!", createdAt: "x" },
                    isHidden: true,
                    myReport: {
                        status: "ACCEPTED",
                        reason: "Ofensiva.",
                        createdAt: "x",
                    },
                }),
            ],
        });

        await renderContent({ services });

        expect(
            services.managerReviewService.listHotelReviews,
        ).toHaveBeenCalledWith(MANAGER, HOTEL.id, { page: 1, pageSize: 10 });
        expect(screen.getByRole("combobox", { name: "Hotel" })).toHaveValue(
            HOTEL.id,
        );
        expect(
            screen.getByText("2 avaliações de Pousada Serra Azul"),
        ).toBeInTheDocument();
        const pending = screen.getByRole("article", {
            name: "Avaliação de Ana S.",
        });
        expect(
            within(pending).getByRole("button", { name: "Responder" }),
        ).toBeInTheDocument();
        expect(
            within(pending).getByRole("button", { name: "Denunciar" }),
        ).toBeInTheDocument();
        const handled = screen.getByRole("article", {
            name: "Avaliação de Rafael T.",
        });
        expect(
            within(handled).getByText("Resposta de Pousada Serra Azul"),
        ).toBeInTheDocument();
        expect(
            within(handled).getByText("Denúncia aceita: avaliação oculta"),
        ).toBeInTheDocument();
        expect(within(handled).queryByRole("button")).not.toBeInTheDocument();
    });

    it("lists the requested hotel and paginates within it", async () => {
        const services = createServices({
            items: [buildReview()],
            total: 25,
        });

        await renderContent({
            query: { hotelId: OTHER_HOTEL.id, page: 1, pageSize: 10 },
            services,
        });

        expect(
            services.managerReviewService.listHotelReviews,
        ).toHaveBeenCalledWith(MANAGER, OTHER_HOTEL.id, {
            page: 1,
            pageSize: 10,
        });
        expect(
            screen.getByRole("link", { name: "Próxima página" }),
        ).toHaveAttribute(
            "href",
            `/manager/reviews?hotelId=${OTHER_HOTEL.id}&page=2`,
        );
    });

    it("shows an empty state for a hotel without reviews", async () => {
        await renderContent({ services: createServices() });

        expect(screen.getByText("Nenhuma avaliação ainda")).toBeInTheDocument();
    });

    it("logs and shows an error when loading fails", async () => {
        const services = createServices();
        services.managerReviewService.listHotelReviews.mockRejectedValue(
            new Error("database down"),
        );
        const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});

        await renderContent({ services });

        expect(screen.getByRole("alert")).toHaveTextContent(
            MANAGER_REVIEWS_ERROR_MESSAGE,
        );
        expect(errorSpy).toHaveBeenCalledWith(
            "Manager reviews failed to load",
            expect.any(Object),
        );
    });
});
