import { beforeEach, describe, expect, it, vi } from "vitest";
import PublicHotelPage, {
    generateMetadata,
} from "../../../src/app/hotels/[id]/page.jsx";
import { HOTEL_POLICY_TYPES } from "../../../src/constants/hotel-policy-types.js";
import { ERROR_CODES, NotFoundError } from "../../../src/lib/errors.js";
import { PublicHotelGallery } from "../../../src/modules/hotels/components/public-hotel-gallery.jsx";
import {
    PublicHotelAcceptances,
    PublicHotelAmenities,
    PublicHotelDescription,
    PublicHotelHeader,
    PublicHotelPolicies,
    PublicHotelUnits,
} from "../../../src/modules/hotels/components/public-hotel-sections.jsx";
import { USER_ROLES } from "../../../src/constants/user-roles.js";
import { FavoriteButton } from "../../../src/modules/favorites/components/favorite-button.jsx";
import { HotelReviewList } from "../../../src/modules/reviews/components/hotel-review-list.jsx";

const {
    getHotel,
    listHotelReviews,
    notFound,
    requirePageAuth,
    requirePageRole,
    getCurrentUser,
} = vi.hoisted(() => ({
    getHotel: vi.fn(),
    listHotelReviews: vi.fn(),
    notFound: vi.fn(() => {
        throw new Error("NEXT_NOT_FOUND");
    }),
    requirePageAuth: vi.fn(),
    requirePageRole: vi.fn(),
    getCurrentUser: vi.fn(),
}));

vi.mock("next/navigation", () => ({ notFound }));
vi.mock("../../../src/services/public-catalog-service.js", () => ({
    publicCatalogService: { getHotel },
}));
vi.mock("../../../src/services/public-review-service.js", () => ({
    publicReviewService: { listHotelReviews },
}));
vi.mock("../../../src/modules/auth/guards.js", () => ({
    getCurrentUser,
    requirePageAuth,
    requirePageRole,
}));

const HOTEL_ID = "5b0c2a9e-4f1d-4c3a-9b8e-1f2d3c4b5a69";
const HOTEL = Object.freeze({
    id: HOTEL_ID,
    name: "Pousada Serra Azul",
    description: "Pousada com vista para a serra.",
    category: "Pousada",
    rating: { average: null, count: 0 },
    images: [
        {
            id: "img-1",
            url: "https://img.test/1.jpg",
            isCover: false,
            position: 0,
            width: 800,
            height: 600,
        },
        {
            id: "img-2",
            url: "https://img.test/2.jpg",
            isCover: true,
            position: 1,
            width: 800,
            height: 600,
        },
    ],
    amenities: [{ id: "am-1", name: "Wi-Fi" }],
    acceptances: [
        {
            id: "ac-1",
            type: "PETS",
            typeName: "Animais de estimação",
            customLabel: null,
            isAllowed: false,
            details: null,
        },
    ],
    policies: [
        {
            id: "po-1",
            type: HOTEL_POLICY_TYPES.CANCELLATION,
            title: "Cancelamento gratuito",
            description: "Até 24h antes do check-in.",
        },
    ],
    units: [
        {
            id: "unit-1",
            name: "Unidade Centro",
            address: {
                neighborhood: "Centro",
                city: "Gramado",
                state: "RS",
                latitude: null,
                longitude: null,
            },
            coverImage: null,
        },
    ],
});

const REVIEWS = Object.freeze({ items: [], page: 1, pageSize: 10, total: 0 });

function buildProps(id = HOTEL_ID, searchParams = {}) {
    return {
        params: Promise.resolve({ id }),
        searchParams: Promise.resolve(searchParams),
    };
}

function findElementByType(element, type) {
    if (!element || typeof element !== "object") {
        return null;
    }
    if (element.type === type) {
        return element;
    }
    const children = [element.props?.children].flat();
    for (const child of children) {
        const match = findElementByType(child, type);
        if (match) {
            return match;
        }
    }
    return null;
}

describe("PublicHotelPage", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        getHotel.mockResolvedValue(HOTEL);
        getCurrentUser.mockResolvedValue(null);
        listHotelReviews.mockResolvedValue(REVIEWS);
    });

    it("lists the first page of reviews for the viewer", async () => {
        const viewer = { id: "customer-1", role: USER_ROLES.CUSTOMER };
        getCurrentUser.mockResolvedValue(viewer);

        const page = await PublicHotelPage(buildProps());
        const list = findElementByType(page, HotelReviewList);

        expect(listHotelReviews).toHaveBeenCalledWith(
            HOTEL_ID,
            { page: 1, pageSize: 10 },
            viewer,
        );
        expect(list.props.reviews).toBe(REVIEWS);
        expect(list.props.buildPageHref(2)).toBe(
            `/hotels/${HOTEL_ID}?reviewsPage=2#avaliacoes`,
        );
    });

    it.each([
        ["3", 3],
        ["0", 1],
        ["abc", 1],
    ])("reads reviewsPage=%s as page %i", async (value, expected) => {
        await PublicHotelPage(buildProps(HOTEL_ID, { reviewsPage: value }));

        expect(listHotelReviews).toHaveBeenCalledWith(
            HOTEL_ID,
            { page: expected, pageSize: 10 },
            null,
        );
    });

    it("shows the favorite button for a visitor, who is sent to login", async () => {
        const page = await PublicHotelPage(buildProps());

        expect(findElementByType(page, FavoriteButton).props).toMatchObject({
            kind: "hotel",
            targetId: HOTEL_ID,
            targetName: HOTEL.name,
            isSignedIn: false,
            isCustomer: false,
        });
    });

    it("marks a signed-in customer on the favorite button", async () => {
        getCurrentUser.mockResolvedValue({
            id: "customer-1",
            role: USER_ROLES.CUSTOMER,
        });

        const page = await PublicHotelPage(buildProps());

        expect(findElementByType(page, FavoriteButton).props).toMatchObject({
            isSignedIn: true,
            isCustomer: true,
        });
    });

    it("renders the published hotel without login", async () => {
        const page = await PublicHotelPage(buildProps());

        expect(getHotel).toHaveBeenCalledWith(HOTEL_ID);
        expect(requirePageAuth).not.toHaveBeenCalled();
        expect(requirePageRole).not.toHaveBeenCalled();
        expect(findElementByType(page, PublicHotelHeader).props.hotel).toBe(
            HOTEL,
        );
        expect(
            findElementByType(page, PublicHotelDescription).props.description,
        ).toBe(HOTEL.description);
        expect(
            findElementByType(page, PublicHotelAmenities).props.amenities,
        ).toBe(HOTEL.amenities);
        expect(
            findElementByType(page, PublicHotelAcceptances).props.acceptances,
        ).toBe(HOTEL.acceptances);
        expect(
            findElementByType(page, PublicHotelPolicies).props.policies,
        ).toBe(HOTEL.policies);
        expect(findElementByType(page, PublicHotelUnits).props.units).toBe(
            HOTEL.units,
        );
    });

    it("opens the gallery on the cover photo", async () => {
        const page = await PublicHotelPage(buildProps());
        const gallery = findElementByType(page, PublicHotelGallery);

        expect(gallery.props.hotelName).toBe("Pousada Serra Azul");
        expect(gallery.props.images.map(({ id }) => id)).toEqual([
            "img-2",
            "img-1",
        ]);
    });

    it("answers 404 for a hotel that is not published", async () => {
        getHotel.mockRejectedValue(
            new NotFoundError(
                ERROR_CODES.HOTEL_NOT_FOUND,
                "Hotel não encontrado.",
            ),
        );

        await expect(PublicHotelPage(buildProps())).rejects.toThrow(
            "NEXT_NOT_FOUND",
        );
        expect(notFound).toHaveBeenCalledTimes(1);
    });

    it("answers 404 for an invalid id without reading the catalog", async () => {
        await expect(PublicHotelPage(buildProps("abc"))).rejects.toThrow(
            "NEXT_NOT_FOUND",
        );
        expect(getHotel).not.toHaveBeenCalled();
    });

    it("rethrows unexpected errors", async () => {
        getHotel.mockRejectedValue(new Error("database down"));

        await expect(PublicHotelPage(buildProps())).rejects.toThrow(
            "database down",
        );
        expect(notFound).not.toHaveBeenCalled();
    });
});

describe("generateMetadata", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("uses the hotel name and description", async () => {
        getHotel.mockResolvedValue(HOTEL);

        await expect(generateMetadata(buildProps())).resolves.toEqual({
            title: "Pousada Serra Azul | Reserva de Hotéis",
            description: "Pousada com vista para a serra.",
        });
    });

    it("uses a generic title when the hotel is not public", async () => {
        getHotel.mockRejectedValue(
            new NotFoundError(
                ERROR_CODES.HOTEL_NOT_FOUND,
                "Hotel não encontrado.",
            ),
        );

        await expect(generateMetadata(buildProps())).resolves.toEqual({
            title: "Hotel não encontrado | Reserva de Hotéis",
        });
    });
});
