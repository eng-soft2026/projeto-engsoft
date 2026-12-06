import {
    groupNightPrices,
    hasDiscount,
} from "../rooms/public-room-presenter.js";

export const EMPTY_CART_MESSAGE =
    "Seu carrinho está vazio. Escolha um quarto para reservar.";
export const INVALID_CART_MESSAGE =
    "Não foi possível ler o carrinho. Esvazie-o e escolha os quartos de novo.";
export const UNAVAILABLE_UNIT_MESSAGE =
    "A unidade deste carrinho não está mais disponível para reserva.";
export const UNAVAILABLE_ROOMS_MESSAGE =
    "Alguns quartos do carrinho não estão disponíveis nas datas escolhidas. Remova-os para continuar.";
export const UNKNOWN_ROOM_LABEL = "Quarto indisponível";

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

export function formatCartRoomLabel(room) {
    if (!room.number) {
        return UNKNOWN_ROOM_LABEL;
    }
    return `Quarto ${room.number} · ${room.roomTypeName}`;
}
