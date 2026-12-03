export function hasDateConflict(rangeA, rangeB) {
    return rangeA.checkIn < rangeB.checkOut && rangeA.checkOut > rangeB.checkIn;
}

export function buildOverlapWhere(
    range,
    startField = "startAt",
    endField = "endAt",
) {
    return {
        [startField]: { lt: range.checkOut },
        [endField]: { gt: range.checkIn },
    };
}
