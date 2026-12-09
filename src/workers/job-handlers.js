import { createReservationExpirationHandler } from "./handlers/reservation-expiration-handler.js";

export const jobHandlers = Object.freeze([
    createReservationExpirationHandler(),
]);
