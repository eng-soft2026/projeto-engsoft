import { dateToCalendarDate } from "../../utils/calendar-date.js";
import {
    countPhysicalCapacity,
    listStayNights,
} from "../reservations/overbooking-rules.js";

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

export function evaluateUnitNights({ units, soldNights, range }) {
    const nights = listStayNights(range);
    const soldByNight = countSoldNightsByUnit(soldNights);
    const evaluations = [];
    for (const unit of units) {
        const capacitySource = { rooms: unit.rooms, unitBlocks: unit.blocks };
        for (const night of nights) {
            evaluations.push({
                unit,
                date: dateToCalendarDate(night),
                physicalCapacity: countPhysicalCapacity(capacitySource, night),
                occupied: soldByNight.get(buildNightKey(unit.id, night)) ?? 0,
            });
        }
    }
    return evaluations;
}

export function isOverPhysicalCapacity({ occupied, physicalCapacity }) {
    return occupied > physicalCapacity;
}
