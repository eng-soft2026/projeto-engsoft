import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { homeRepository as defaultHomeRepository } from "../repositories/home-repository.js";
import { promotionRepository as defaultPromotionRepository } from "../repositories/promotion-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../utils/calendar-date.js";
import { toDecimalString } from "../utils/money.js";

export const POPULAR_DESTINATIONS_LIMIT = 8;

export const OFFERS_LIMIT = 8;

function buildDestinationKey({ city, state }) {
    return `${state}|${city}`;
}

export function rankPopularDestinations(
    stays,
    limit = POPULAR_DESTINATIONS_LIMIT,
) {
    const destinations = new Map();
    for (const { city, state, checkIns } of stays) {
        const key = buildDestinationKey({ city, state });
        const current = destinations.get(key) ?? { city, state, checkIns: 0 };
        current.checkIns += checkIns;
        destinations.set(key, current);
    }
    return [...destinations.values()]
        .sort(
            (first, second) =>
                second.checkIns - first.checkIns ||
                first.city.localeCompare(second.city, "pt-BR") ||
                first.state.localeCompare(second.state, "pt-BR"),
        )
        .slice(0, limit);
}

function presentOfferHotel({ id, name, category, images }) {
    const [cover] = images;
    return {
        id,
        name,
        category,
        coverImage: cover
            ? { url: cover.url, width: cover.width, height: cover.height }
            : null,
    };
}

export function presentOffer(offer) {
    return {
        id: offer.id,
        name: offer.name,
        discountType: offer.discountType,
        discountValue: toDecimalString(offer.discountValue),
        minimumNights: offer.minimumNights,
        stayFrom: dateToCalendarDate(offer.stayFrom),
        stayUntil: dateToCalendarDate(offer.stayUntil),
        validUntil: dateToCalendarDate(offer.validUntil),
        hotel: presentOfferHotel(offer.hotel),
    };
}

export function createHomeService({
    homeRepository = defaultHomeRepository,
    promotionRepository = defaultPromotionRepository,
    clock = () => new Date(),
    timeZone = BUSINESS_TIME_ZONE,
} = {}) {
    async function listPopularDestinations() {
        const roomStays = await homeRepository.countCompletedStaysByRoom();
        if (roomStays.length === 0) {
            return [];
        }
        const rooms = await homeRepository.findRoomCities(
            roomStays.map((row) => row.roomId),
        );
        const addressByRoom = new Map(
            rooms.map((room) => [room.id, room.unit.address]),
        );
        const stays = roomStays
            .map((row) => ({
                address: addressByRoom.get(row.roomId),
                checkIns: row._count._all,
            }))
            .filter(({ address }) => address)
            .map(({ address, checkIns }) => ({
                city: address.city,
                state: address.state,
                checkIns,
            }));
        return rankPopularDestinations(stays);
    }

    async function listOffers() {
        const today = getCalendarDateInTimeZone(clock(), timeZone);
        const offers = await promotionRepository.listPublicOffers({
            today: calendarDateToDate(today),
            take: OFFERS_LIMIT,
        });
        return offers.filter((offer) => offer.hotel).map(presentOffer);
    }

    async function getHome() {
        const [popularDestinations, offers] = await Promise.all([
            listPopularDestinations(),
            listOffers(),
        ]);
        return { popularDestinations, topRatedHotels: [], offers };
    }

    return Object.freeze({ getHome });
}

export const homeService = createHomeService();
