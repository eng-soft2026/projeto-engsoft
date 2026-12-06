export const FIRST_UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
export const SECOND_UNIT_ID = "7a2b9c1d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
export const SEARCH_ID = "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e";

export function buildSearchResult(overrides = {}) {
    return {
        unitId: FIRST_UNIT_ID,
        unitName: "Unidade Centro",
        hotel: {
            id: "hotel-1",
            name: "Hotel Atlântico",
            category: "4 estrelas",
        },
        location: {
            neighborhood: "Gonzaga",
            city: "Santos",
            state: "SP",
            latitude: null,
            longitude: null,
        },
        coverImage: null,
        availableRoomCount: 2,
        price: { total: "1350.00", perNight: "450.00", nights: 3 },
        rating: { average: null, count: 0 },
        href: `/units/${FIRST_UNIT_ID}`,
        ...overrides,
    };
}
