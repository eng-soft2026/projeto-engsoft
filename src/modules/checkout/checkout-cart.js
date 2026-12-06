import { z } from "zod";
import { RESERVATION_HOLD } from "../../constants/reservation-hold.js";

export const CHECKOUT_CART_STORAGE_KEY = "checkout-cart";
export const CHECKOUT_PATH = "/checkout";

const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const storedCartSchema = z.object({
    unitId: z.string().min(1),
    checkIn: z.string().regex(CALENDAR_DATE_PATTERN),
    checkOut: z.string().regex(CALENDAR_DATE_PATTERN),
    roomIds: z.array(z.string().min(1)).min(1).max(RESERVATION_HOLD.maxRooms),
});

export function parseStoredCart(rawValue) {
    if (!rawValue) {
        return null;
    }
    try {
        const result = storedCartSchema.safeParse(JSON.parse(rawValue));
        return result.success ? result.data : null;
    } catch {
        return null;
    }
}

export function serializeCart(cart) {
    return JSON.stringify(cart);
}

function isSameStay(cart, { unitId, checkIn, checkOut }) {
    return (
        cart.unitId === unitId &&
        cart.checkIn === checkIn &&
        cart.checkOut === checkOut
    );
}

export function isRoomInCart(cart, item) {
    if (!cart || !isSameStay(cart, item)) {
        return false;
    }
    return cart.roomIds.includes(item.roomId);
}

export function requiresCartReplacement(cart, item) {
    return Boolean(cart) && !isSameStay(cart, item);
}

export function isCartFull(cart, item) {
    if (!cart || requiresCartReplacement(cart, item)) {
        return false;
    }
    return cart.roomIds.length >= RESERVATION_HOLD.maxRooms;
}

export function addRoomToCart(cart, item) {
    const { roomId, unitId, checkIn, checkOut } = item;
    if (!cart || requiresCartReplacement(cart, item)) {
        return { unitId, checkIn, checkOut, roomIds: [roomId] };
    }
    if (cart.roomIds.includes(roomId) || isCartFull(cart, item)) {
        return cart;
    }
    return { ...cart, roomIds: [...cart.roomIds, roomId] };
}

export function removeRoomFromCart(cart, roomId) {
    if (!cart) {
        return null;
    }
    const roomIds = cart.roomIds.filter((id) => id !== roomId);
    return roomIds.length === 0 ? null : { ...cart, roomIds };
}

export function countCartRooms(cart) {
    return cart ? cart.roomIds.length : 0;
}
