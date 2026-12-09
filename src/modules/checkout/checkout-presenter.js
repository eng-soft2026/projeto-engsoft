import {
    groupNightPrices,
    hasDiscount,
} from "../rooms/public-room-presenter.js";
import { UNAVAILABLE_UNIT_MESSAGE } from "./checkout-messages.js";

export { UNAVAILABLE_UNIT_MESSAGE };

function toOptionalDiscount(amount) {
    return hasDiscount(amount) ? amount : null;
}

function describeCartRoom(roomId, availableById, unitRoomsById) {
    const room = availableById.get(roomId) ?? unitRoomsById.get(roomId);
    return {
        id: roomId,
        number: room?.number ?? null,
        roomTypeName: room?.roomType.name ?? null,
        isAvailable: availableById.has(roomId),
    };
}

export function selectCartRooms(roomIds, { availableRooms, unitRooms }) {
    const availableById = new Map(
        availableRooms.map((room) => [room.id, room]),
    );
    const unitRoomsById = new Map(unitRooms.map((room) => [room.id, room]));
    const cartRooms = roomIds.map((roomId) =>
        describeCartRoom(roomId, availableById, unitRoomsById),
    );
    return {
        cartRooms,
        bookableRooms: roomIds
            .filter((roomId) => availableById.has(roomId))
            .map((roomId) => availableById.get(roomId)),
    };
}

function presentRoomQuote(room, roomQuote) {
    return {
        id: room.id,
        number: room.number,
        floor: room.floor,
        roomTypeName: room.roomType.name,
        maxGuests: room.roomType.maxGuests,
        nightGroups: groupNightPrices(roomQuote.nights),
        subtotalAmount: roomQuote.subtotalAmount,
        discountAmount: toOptionalDiscount(roomQuote.discountAmount),
        promotionName: roomQuote.promotion?.name ?? null,
        serviceFee: roomQuote.serviceFee,
        totalPrice: roomQuote.totalPrice,
    };
}

function presentTotals(totals) {
    return {
        subtotalAmount: totals.subtotalAmount,
        discountAmount: toOptionalDiscount(totals.discountAmount),
        serviceFee: totals.serviceFee,
        totalAmount: totals.totalAmount,
    };
}

export function presentCheckout({
    stay,
    unit,
    cartRooms,
    bookableRooms,
    quote,
}) {
    const quoteByRoomId = new Map(
        (quote?.rooms ?? []).map((roomQuote) => [roomQuote.roomId, roomQuote]),
    );
    return {
        error: null,
        unit: {
            id: unit.id,
            name: unit.name,
            hotelName: unit.hotel.name,
            checkInTime: unit.checkInTime,
            checkOutTime: unit.checkOutTime,
        },
        checkIn: stay.checkIn,
        checkOut: stay.checkOut,
        nightCount: quote?.nightCount ?? null,
        cartRooms,
        hasUnavailableRooms: cartRooms.some((room) => !room.isAvailable),
        rooms: bookableRooms.map((room) =>
            presentRoomQuote(room, quoteByRoomId.get(room.id)),
        ),
        totals: quote ? presentTotals(quote.totals) : null,
    };
}

export function presentCheckoutError(message) {
    return { error: message };
}
