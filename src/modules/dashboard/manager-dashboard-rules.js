import { Decimal } from "../../generated/prisma/internal/prismaNamespace.ts";
import { floorToCents, toDecimalString } from "../../utils/money.js";
import {
    evaluateUnitNights,
    isOverPhysicalCapacity,
} from "./unit-night-capacity.js";

const PERCENT_BASE = 100;

export function resolveDefaultPeriod(today) {
    const [year, month] = today.split("-").map(Number);
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    const pad = (value) => String(value).padStart(2, "0");
    return {
        from: `${year}-${pad(month)}-01`,
        to: `${nextYear}-${pad(nextMonth)}-01`,
    };
}

export function computeRate(part, whole) {
    if (whole === 0) {
        return toDecimalString(0);
    }
    return toDecimalString(
        floorToCents(new Decimal(part).times(PERCENT_BASE).dividedBy(whole)),
    );
}

export function computeAverageTicket(grossAmount, reservationsCount) {
    if (reservationsCount === 0) {
        return toDecimalString(0);
    }
    return toDecimalString(
        floorToCents(new Decimal(grossAmount).dividedBy(reservationsCount)),
    );
}

export function presentRevenue(
    grossAmount,
    platformCommission,
    reservationsCount,
) {
    return {
        grossAmount: toDecimalString(grossAmount),
        platformCommission: toDecimalString(platformCommission),
        netAmount: toDecimalString(
            new Decimal(grossAmount).minus(platformCommission),
        ),
        averageTicket: computeAverageTicket(grossAmount, reservationsCount),
    };
}

export function computeOccupancy({ units, soldNights, range }) {
    const evaluations = evaluateUnitNights({ units, soldNights, range });
    const availableNights = evaluations.reduce(
        (total, evaluation) => total + evaluation.physicalCapacity,
        0,
    );
    const alerts = evaluations
        .filter(isOverPhysicalCapacity)
        .map(({ unit, date, occupied, physicalCapacity }) => ({
            unitId: unit.id,
            unitName: unit.name,
            date,
            occupied,
            physicalCapacity,
        }));
    return {
        soldNights: soldNights.length,
        availableNights,
        rate: computeRate(soldNights.length, availableNights),
        overbookingAlerts: alerts,
    };
}
