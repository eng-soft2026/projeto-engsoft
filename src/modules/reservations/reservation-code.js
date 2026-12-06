import { randomInt } from "node:crypto";
import { RESERVATION } from "../../constants/reservation.js";

export function generateReservationCode(pickIndex = randomInt) {
    const { codeAlphabet, codeLength } = RESERVATION;
    return Array.from(
        { length: codeLength },
        () => codeAlphabet[pickIndex(codeAlphabet.length)],
    ).join("");
}
