import { toDecimalString } from "../../utils/money.js";
import { HOTEL_PAGE_TITLE_SUFFIX } from "../hotels/public-hotel-presenter.js";
import { sumAmounts } from "../pricing/price-calculation.js";
import { buildUnitResultHref } from "../search/search-result-presenter.js";

export const MISSING_STAY_MESSAGE =
    "Escolha as datas para reservar este quarto.";
export const UNAVAILABLE_ROOM_MESSAGE =
    "Este quarto não está disponível nas datas escolhidas.";

export function formatGuestCapacity(maxGuests) {
    return maxGuests === 1 ? "Até 1 hóspede" : `Até ${maxGuests} hóspedes`;
}

export function formatNightCount(nightCount) {
    return nightCount === 1 ? "1 noite" : `${nightCount} noites`;
}

export function formatRoomTitle(room) {
    return `Quarto ${room.number} · ${room.roomType.name}`;
}

export function buildRoomUnitHref(room, stayParams) {
    return buildUnitResultHref(room.unit.id, stayParams);
}

export function collectRoomAmenities(room) {
    const byId = new Map();
    for (const amenity of [...room.roomType.amenities, ...room.amenities]) {
        byId.set(amenity.id, amenity);
    }
    return [...byId.values()].sort((first, second) =>
        first.name.localeCompare(second.name, "pt-BR"),
    );
}

export function groupNightPrices(nights) {
    const pricesByValue = new Map();
    for (const night of nights) {
        const prices = pricesByValue.get(night.appliedPrice) ?? [];
        pricesByValue.set(night.appliedPrice, [...prices, night.appliedPrice]);
    }
    return [...pricesByValue.entries()].map(([price, prices]) => ({
        price,
        nightCount: prices.length,
        amount: toDecimalString(sumAmounts(prices)),
    }));
}

export function hasDiscount(discountAmount) {
    return /[1-9]/.test(discountAmount);
}

export function presentPriceSummary(quote) {
    const [roomQuote] = quote.rooms;
    return {
        nightCount: quote.nightCount,
        nightGroups: groupNightPrices(roomQuote.nights),
        subtotalAmount: roomQuote.subtotalAmount,
        discountAmount: hasDiscount(roomQuote.discountAmount)
            ? roomQuote.discountAmount
            : null,
        serviceFee: roomQuote.serviceFee,
        totalPrice: roomQuote.totalPrice,
    };
}

export function resolveBookingState({ hasDates, isAvailable, stayError }) {
    if (stayError) {
        return { isBookable: false, reason: stayError };
    }
    if (!hasDates) {
        return { isBookable: false, reason: MISSING_STAY_MESSAGE };
    }
    if (!isAvailable) {
        return { isBookable: false, reason: UNAVAILABLE_ROOM_MESSAGE };
    }
    return { isBookable: true, reason: null };
}

export function buildRoomMetadata(room) {
    if (!room) {
        return {
            title: `Quarto não encontrado | ${HOTEL_PAGE_TITLE_SUFFIX}`,
        };
    }
    return {
        title: `${formatRoomTitle(room)} - ${room.hotel.name} | ${HOTEL_PAGE_TITLE_SUFFIX}`,
        description: `${room.roomType.name} na unidade ${room.unit.name} do ${room.hotel.name}.`,
    };
}
