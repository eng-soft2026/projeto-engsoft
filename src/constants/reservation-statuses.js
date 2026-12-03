import {
    ReservationRoomStatus,
    ReservationStatus,
} from "../generated/prisma/enums.ts";

export const RESERVATION_STATUSES = Object.freeze({ ...ReservationStatus });

export const RESERVATION_ROOM_STATUSES = Object.freeze({
    ...ReservationRoomStatus,
});
