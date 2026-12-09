import { Decimal } from "../generated/prisma/internal/prismaNamespace.ts";
import { MONEY_DECIMAL_PLACES } from "../constants/room.js";

const CENTS_PER_UNIT = 100;

export function createDecimalPattern(maxIntegerDigits) {
    return new RegExp(
        String.raw`^\d{1,${maxIntegerDigits}}(\.\d{1,${MONEY_DECIMAL_PLACES}})?$`,
    );
}

export function toDecimalString(value) {
    return new Decimal(value).toFixed(MONEY_DECIMAL_PLACES);
}

export function floorToCents(value) {
    return new Decimal(value).toDecimalPlaces(
        MONEY_DECIMAL_PLACES,
        Decimal.ROUND_DOWN,
    );
}

export function toCents(value) {
    return floorToCents(value).times(CENTS_PER_UNIT).toNumber();
}

export function formatDecimal(value) {
    if (value === null || value === undefined) {
        return null;
    }
    return toDecimalString(value);
}

export function compareAmounts(first, second) {
    return new Decimal(first).comparedTo(new Decimal(second));
}
