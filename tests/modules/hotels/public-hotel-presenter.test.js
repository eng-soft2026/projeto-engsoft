import { describe, expect, it } from "vitest";
import { HOTEL_POLICY_TYPES } from "../../../src/constants/hotel-policy-types.js";
import {
    METADATA_DESCRIPTION_MAX_LENGTH,
    buildHotelMetadata,
    formatAcceptanceStatus,
    orderGalleryImages,
    presentAcceptance,
    presentPolicy,
} from "../../../src/modules/hotels/public-hotel-presenter.js";

describe("formatAcceptanceStatus", () => {
    it("describes allowed and refused rules", () => {
        expect(formatAcceptanceStatus(true)).toBe("Permitido");
        expect(formatAcceptanceStatus(false)).toBe("Não permitido");
    });
});

describe("presentAcceptance", () => {
    it("uses the type name when there is no custom label", () => {
        expect(
            presentAcceptance({
                id: "a-1",
                type: "PETS",
                typeName: "Animais de estimação",
                customLabel: null,
                isAllowed: true,
                details: "Até 10 kg.",
            }),
        ).toEqual({
            id: "a-1",
            label: "Animais de estimação",
            status: "Permitido",
            isAllowed: true,
            details: "Até 10 kg.",
        });
    });

    it("uses the custom label of an OTHER rule and drops empty details", () => {
        expect(
            presentAcceptance({
                id: "a-2",
                type: "OTHER",
                typeName: "Outras regras",
                customLabel: "Instrumentos musicais",
                isAllowed: false,
                details: "",
            }),
        ).toEqual({
            id: "a-2",
            label: "Instrumentos musicais",
            status: "Não permitido",
            isAllowed: false,
            details: null,
        });
    });
});

describe("presentPolicy", () => {
    it("adds the Portuguese label of the policy type", () => {
        expect(
            presentPolicy({
                id: "p-1",
                type: HOTEL_POLICY_TYPES.QUIET_HOURS,
                title: "Silêncio",
                description: "Das 22h às 8h.",
            }),
        ).toEqual({
            id: "p-1",
            typeLabel: "Horário de silêncio",
            title: "Silêncio",
            description: "Das 22h às 8h.",
        });
    });
});

describe("orderGalleryImages", () => {
    it("puts the cover first and keeps the others by position", () => {
        const images = [
            { id: "c", position: 2, isCover: false },
            { id: "a", position: 0, isCover: false },
            { id: "b", position: 1, isCover: true },
        ];

        expect(orderGalleryImages(images).map(({ id }) => id)).toEqual([
            "b",
            "a",
            "c",
        ]);
    });

    it("keeps the position order without a cover", () => {
        const images = [
            { id: "b", position: 1, isCover: false },
            { id: "a", position: 0, isCover: false },
        ];

        expect(orderGalleryImages(images).map(({ id }) => id)).toEqual([
            "a",
            "b",
        ]);
    });
});

describe("buildHotelMetadata", () => {
    it("uses the hotel name and description", () => {
        expect(
            buildHotelMetadata({
                name: "Pousada Serra Azul",
                description: "Vista  para\na serra.",
            }),
        ).toEqual({
            title: "Pousada Serra Azul | Reserva de Hotéis",
            description: "Vista para a serra.",
        });
    });

    it("truncates a long description", () => {
        const { description } = buildHotelMetadata({
            name: "Hotel",
            description: "a".repeat(300),
        });

        expect(description).toHaveLength(METADATA_DESCRIPTION_MAX_LENGTH);
        expect(description.endsWith("…")).toBe(true);
    });

    it("uses a generic title for a missing hotel", () => {
        expect(buildHotelMetadata(null)).toEqual({
            title: "Hotel não encontrado | Reserva de Hotéis",
        });
    });
});
