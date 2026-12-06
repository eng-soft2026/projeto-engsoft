import { ERROR_CODES, NotFoundError } from "../lib/errors.js";
import {
    applyNoPromotion,
    calculateReservationTotals,
    calculateRoomQuote,
    listStayDates,
} from "../modules/pricing/price-calculation.js";
import { pricingRepository as defaultPricingRepository } from "../repositories/pricing-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
} from "../utils/calendar-date.js";

function toPricedRoom(room) {
    return {
        roomId: room.id,
        roomPrice: room.priceHistory[0]?.price ?? null,
        roomTypePrice: room.roomType.defaultPrice,
        periods: room.pricePeriods.map((period) => ({
            startDate: dateToCalendarDate(period.startDate),
            endDate: dateToCalendarDate(period.endDate),
            price: period.price,
        })),
    };
}

export function createPricingService({
    pricingRepository = defaultPricingRepository,
    applyPromotion = applyNoPromotion,
} = {}) {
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
        const items = uniqueIds.map((roomId) =>
            calculateRoomQuote(
                toPricedRoom(roomsById.get(roomId)),
                stayDates,
                applyPromotion,
            ),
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
