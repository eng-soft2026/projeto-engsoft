import { formatPhone } from "../../utils/brazilian-phone.js";
import { HOTEL_PAGE_TITLE_SUFFIX } from "../hotels/public-hotel-presenter.js";
import {
    buildStayHref,
    pickStayParams,
} from "../search/search-result-presenter.js";

export const ROOM_PATH_PREFIX = "/rooms";
export const HOTEL_PATH_PREFIX = "/hotels";
export const UNBOOKABLE_STAY_MESSAGE =
    "As datas da busca não podem ser reservadas. Escolha um check-in a partir de hoje e em até 1 ano.";

export function formatCheckInTime(time) {
    return `Check-in a partir das ${time}`;
}

export function formatCheckOutTime(time) {
    return `Check-out até as ${time}`;
}

export function presentPhones(phones) {
    return phones.map(({ id, phone }) => ({
        id,
        label: formatPhone(phone),
        href: `tel:+55${phone.replace(/\D/g, "")}`,
    }));
}

export function formatStreetAddress({ street, number, complement }) {
    const line = `${street}, ${number}`;
    return complement ? `${line} - ${complement}` : line;
}

export function formatZipCode(zipCode) {
    const digits = String(zipCode).replace(/\D/g, "");
    if (digits.length !== 8) {
        return zipCode;
    }
    return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

export function toMapCoordinates(address) {
    if (!address || address.latitude === null || address.longitude === null) {
        return null;
    }
    return {
        latitude: Number(address.latitude),
        longitude: Number(address.longitude),
    };
}

export function filterAvailableRooms(rooms, availableRoomIds) {
    if (!availableRoomIds) {
        return rooms;
    }
    const available = new Set(availableRoomIds);
    return rooms.filter((room) => available.has(room.id));
}

export function buildRoomHref(roomId, query) {
    return buildStayHref(
        `${ROOM_PATH_PREFIX}/${encodeURIComponent(roomId)}`,
        query,
    );
}

export function buildHotelHref(hotelId) {
    return `${HOTEL_PATH_PREFIX}/${encodeURIComponent(hotelId)}`;
}

export function pickUnitStayParams(searchParams) {
    const entries = Object.entries(searchParams ?? {}).map(([key, value]) => [
        key,
        Array.isArray(value) ? value[0] : value,
    ]);
    return pickStayParams(Object.fromEntries(entries));
}

export function buildUnitMetadata(unit) {
    if (!unit) {
        return {
            title: `Unidade não encontrada | ${HOTEL_PAGE_TITLE_SUFFIX}`,
        };
    }
    const place = unit.address
        ? ` em ${unit.address.city} - ${unit.address.state}`
        : "";
    return {
        title: `${unit.name} - ${unit.hotel.name} | ${HOTEL_PAGE_TITLE_SUFFIX}`,
        description: `Quartos da unidade ${unit.name} do ${unit.hotel.name}${place}.`,
    };
}
