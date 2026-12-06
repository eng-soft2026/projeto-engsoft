import { z } from "zod";
import { createReservationHoldSchema } from "../../schemas/reservation-hold-schemas.js";
import { CHECKOUT_PATH } from "./checkout-cart.js";

const ROOM_IDS_SEPARATOR = ",";

const unitIdSchema = z.uuid();

function pickFirst(value) {
    return Array.isArray(value) ? value[0] : value;
}

function splitRoomIds(value) {
    if (typeof value !== "string") {
        return undefined;
    }
    return value.split(ROOM_IDS_SEPARATOR).filter(Boolean);
}

export function parseCheckoutQuery(searchParams = {}) {
    const unitId = unitIdSchema.safeParse(pickFirst(searchParams.unitId));
    const stay = createReservationHoldSchema.safeParse({
        roomIds: splitRoomIds(pickFirst(searchParams.roomIds)),
        checkIn: pickFirst(searchParams.checkIn),
        checkOut: pickFirst(searchParams.checkOut),
    });
    if (!unitId.success || !stay.success) {
        return null;
    }
    return {
        unitId: unitId.data,
        checkIn: stay.data.checkIn,
        checkOut: stay.data.checkOut,
        roomIds: [...new Set(stay.data.roomIds)],
    };
}

export function buildCheckoutHref({ unitId, checkIn, checkOut, roomIds }) {
    const params = new URLSearchParams({
        unitId,
        checkIn,
        checkOut,
        roomIds: roomIds.join(ROOM_IDS_SEPARATOR),
    });
    return `${CHECKOUT_PATH}?${params.toString()}`;
}

export function buildCartCheckoutHref(cart) {
    if (!cart) {
        return null;
    }
    const query = parseCheckoutQuery({
        unitId: cart.unitId,
        checkIn: cart.checkIn,
        checkOut: cart.checkOut,
        roomIds: cart.roomIds.join(ROOM_IDS_SEPARATOR),
    });
    return query ? buildCheckoutHref(query) : null;
}
