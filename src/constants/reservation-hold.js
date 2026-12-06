export const RESERVATION_HOLD = Object.freeze({
    ttlSeconds: 15 * 60,
    maxRooms: 20,
    maxNights: 365,
    nightKeyPrefix: "reservation-hold",
    holdKeyPrefix: "reservation-hold-id",
});
