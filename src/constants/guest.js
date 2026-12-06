import { RESERVATION_HOLD } from "./reservation-hold.js";
import { MAX_ROOM_TYPE_GUESTS } from "./room.js";

export const GUEST = Object.freeze({
    nameMinLength: 2,
    nameMaxLength: 150,
    childMaxAge: 12,
    maxAge: 120,
    maxPerReservation: RESERVATION_HOLD.maxRooms * MAX_ROOM_TYPE_GUESTS,
});
