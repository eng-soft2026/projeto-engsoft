import { getHotelPolicyTypeLabel } from "./hotel-policy-labels.js";

export const HOTEL_PAGE_TITLE_SUFFIX = "Reserva de Hotéis";
export const METADATA_DESCRIPTION_MAX_LENGTH = 160;

export function formatAcceptanceStatus(isAllowed) {
    return isAllowed ? "Permitido" : "Não permitido";
}

export function presentAcceptance({
    id,
    typeName,
    customLabel,
    isAllowed,
    details,
}) {
    return {
        id,
        label: customLabel || typeName,
        status: formatAcceptanceStatus(isAllowed),
        isAllowed,
        details: details || null,
    };
}

export function presentPolicy({ id, type, title, description }) {
    return {
        id,
        typeLabel: getHotelPolicyTypeLabel(type),
        title,
        description,
    };
}

export function orderGalleryImages(images) {
    const sorted = [...images].sort(
        (first, second) => first.position - second.position,
    );
    const cover = sorted.find((image) => image.isCover);
    if (!cover) {
        return sorted;
    }
    return [cover, ...sorted.filter((image) => image !== cover)];
}

function truncateDescription(text) {
    const normalized = text.replace(/\s+/g, " ").trim();
    if (normalized.length <= METADATA_DESCRIPTION_MAX_LENGTH) {
        return normalized;
    }
    const sliced = normalized.slice(0, METADATA_DESCRIPTION_MAX_LENGTH - 1);
    return `${sliced.trimEnd()}…`;
}

export function buildHotelMetadata(hotel) {
    if (!hotel) {
        return { title: `Hotel não encontrado | ${HOTEL_PAGE_TITLE_SUFFIX}` };
    }
    return {
        title: `${hotel.name} | ${HOTEL_PAGE_TITLE_SUFFIX}`,
        description: truncateDescription(hotel.description),
    };
}
