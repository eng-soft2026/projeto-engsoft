import { dateToCalendarDate } from "../../utils/calendar-date.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const PERCENT_BASE = 100;

export function computeCommercialCapacity(physicalCapacity, percent) {
    return Math.floor(
        (physicalCapacity * (PERCENT_BASE + percent)) / PERCENT_BASE,
    );
}

export function listStayNights({ checkIn, checkOut }) {
    const nights = [];
    for (
        let time = checkIn.getTime();
        time < checkOut.getTime();
        time += MS_PER_DAY
    ) {
        nights.push(new Date(time));
    }
    return nights;
}

function coversNight(period, night) {
    return period.startAt <= night && period.endAt > night;
}

function isWithinStay(stay, night) {
    return stay.checkIn <= night && stay.checkOut > night;
}

export function countPhysicalCapacity({ rooms, unitBlocks }, night) {
    if (unitBlocks.some((block) => coversNight(block, night))) {
        return 0;
    }
    return rooms.filter(
        (room) => !room.blocks.some((block) => coversNight(block, night)),
    ).length;
}

export function countOccupiedRooms(occupyingStays, night) {
    return occupyingStays.filter((stay) => isWithinStay(stay, night)).length;
}

export function evaluateNightCapacity({
    physicalCapacity,
    occupiedRooms,
    requestedRooms,
    percent,
}) {
    const commercialCapacity = computeCommercialCapacity(
        physicalCapacity,
        percent,
    );
    const occupiedAfter = occupiedRooms + requestedRooms;
    return {
        physicalCapacity,
        commercialCapacity,
        occupiedAfter,
        isAllowed: occupiedAfter <= commercialCapacity,
        isLimitReached: occupiedAfter === commercialCapacity,
    };
}

export function evaluateStayCapacity({
    range,
    rooms,
    unitBlocks,
    occupyingStays,
    requestedRooms,
    percent,
}) {
    const nights = listStayNights(range).map((night) => ({
        night: dateToCalendarDate(night),
        ...evaluateNightCapacity({
            physicalCapacity: countPhysicalCapacity(
                { rooms, unitBlocks },
                night,
            ),
            occupiedRooms: countOccupiedRooms(occupyingStays, night),
            requestedRooms,
            percent,
        }),
    }));
    return {
        isAllowed: nights.every((night) => night.isAllowed),
        limitReachedNights: nights
            .filter((night) => night.isLimitReached)
            .map((night) => night.night),
    };
}
