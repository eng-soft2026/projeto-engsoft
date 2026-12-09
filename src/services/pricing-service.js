import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { ERROR_CODES, NotFoundError } from "../lib/errors.js";
import {
    calculateReservationTotals,
    calculateRoomQuote,
    listStayDates,
} from "../modules/pricing/price-calculation.js";
import { createBestPromotionApplier } from "../modules/promotions/promotion-selection.js";
import { pricingRepository as defaultPricingRepository } from "../repositories/pricing-repository.js";
import { promotionRepository as defaultPromotionRepository } from "../repositories/promotion-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../utils/calendar-date.js";

function toPricedRoom(room) {
    return {
        roomId: room.id,
        unitId: room.unitId,
        roomTypeId: room.roomTypeId,
        hotelId: room.unit.hotelId,
        roomPrice: room.priceHistory[0]?.price ?? null,
        roomTypePrice: room.roomType.defaultPrice,
        periods: room.pricePeriods.map((period) => ({
            startDate: dateToCalendarDate(period.startDate),
            endDate: dateToCalendarDate(period.endDate),
            price: period.price,
        })),
    };
}

function toPromotionCandidate(promotion) {
    return {
        ...promotion,
        validFrom: dateToCalendarDate(promotion.validFrom),
        validUntil: dateToCalendarDate(promotion.validUntil),
        stayFrom: dateToCalendarDate(promotion.stayFrom),
        stayUntil: dateToCalendarDate(promotion.stayUntil),
    };
}

function listDistinct(rooms, field) {
    return [...new Set(rooms.map((room) => room[field]))];
}

function buildTargetIds(rooms) {
    return {
        hotelIds: listDistinct(rooms, "hotelId"),
        unitIds: listDistinct(rooms, "unitId"),
        roomTypeIds: listDistinct(rooms, "roomTypeId"),
        roomIds: listDistinct(rooms, "roomId"),
    };
}

export function createPricingService({
    pricingRepository = defaultPricingRepository,
    promotionRepository = defaultPromotionRepository,
    clock = () => new Date(),
    timeZone = BUSINESS_TIME_ZONE,
} = {}) {
    async function loadPromotionApplier(rooms, stayDates, client) {
        const today = getCalendarDateInTimeZone(clock(), timeZone);
        const promotions = await promotionRepository.listApplicable(
            {
                targetIds: buildTargetIds(rooms),
                today: calendarDateToDate(today),
                firstNight: calendarDateToDate(stayDates[0]),
                lastNight: calendarDateToDate(stayDates.at(-1)),
            },
            client,
        );
        return createBestPromotionApplier(
            promotions.map(toPromotionCandidate),
            today,
        );
    }

    async function quoteStay({ roomIds, checkIn, checkOut }, client) {
        const stayDates = listStayDates(checkIn, checkOut);
        const uniqueIds = [...new Set(roomIds)];
        const rooms = await pricingRepository.findRoomsForPricing(
            uniqueIds,
            {
                checkIn: calendarDateToDate(checkIn),
                checkOut: calendarDateToDate(checkOut),
            },
            client,
        );
        const roomsById = new Map(rooms.map((room) => [room.id, room]));
        if (uniqueIds.some((roomId) => !roomsById.has(roomId))) {
            throw new NotFoundError(
                ERROR_CODES.ROOM_NOT_FOUND,
                "Room not found.",
            );
        }
        const pricedRooms = uniqueIds.map((roomId) =>
            toPricedRoom(roomsById.get(roomId)),
        );
        const applyPromotion = await loadPromotionApplier(
            pricedRooms,
            stayDates,
            client,
        );
        const items = pricedRooms.map((room) =>
            calculateRoomQuote(room, stayDates, applyPromotion),
        );
        return {
            checkIn,
            checkOut,
            nightCount: stayDates.length,
            rooms: items,
            totals: calculateReservationTotals(items),
        };
    }

    return Object.freeze({ quoteStay });
}

export const pricingService = createPricingService();
