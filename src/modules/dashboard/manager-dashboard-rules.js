import { Decimal } from "../../generated/prisma/internal/prismaNamespace.ts";
import { dateToCalendarDate } from "../../utils/calendar-date.js";
import { floorToCents, toDecimalString } from "../../utils/money.js";
import {
    countPhysicalCapacity,
    listStayNights,
} from "../reservations/overbooking-rules.js";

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

function buildNightKey(unitId, night) {
    return `${unitId}|${dateToCalendarDate(night)}`;
}

function countSoldNightsByUnit(soldNights) {
    const counts = new Map();
    for (const { unitId, stayDate } of soldNights) {
        const key = buildNightKey(unitId, stayDate);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
}

export function computeOccupancy({ units, soldNights, range }) {
    const nights = listStayNights(range);
    const soldByNight = countSoldNightsByUnit(soldNights);
    const alerts = [];
    let availableNights = 0;
    for (const unit of units) {
        const capacitySource = { rooms: unit.rooms, unitBlocks: unit.blocks };
        for (const night of nights) {
            const physicalCapacity = countPhysicalCapacity(
                capacitySource,
                night,
            );
            const occupied =
                soldByNight.get(buildNightKey(unit.id, night)) ?? 0;
            availableNights += physicalCapacity;
            if (occupied > physicalCapacity) {
                alerts.push({
                    unitId: unit.id,
                    unitName: unit.name,
                    date: dateToCalendarDate(night),
                    occupied,
                    physicalCapacity,
                });
            }
        }
    }
    return {
        soldNights: soldNights.length,
        availableNights,
        rate: computeRate(soldNights.length, availableNights),
        overbookingAlerts: alerts,
    };
}
