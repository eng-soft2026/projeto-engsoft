import { RESERVATION_ROOM_STATUSES } from "../../constants/reservation-statuses.js";
import { BUSINESS_TIME_ZONE } from "../../constants/time-zone.js";
import { Decimal } from "../../generated/prisma/internal/prismaNamespace.ts";
import { countPhysicalCapacity } from "../reservations/overbooking-rules.js";
import { REVENUE_ROOM_STATUSES } from "../../repositories/manager-dashboard-repository.js";
import {
    dateToCalendarDate,
    zonedDateTimeToDate,
} from "../../utils/calendar-date.js";
import { toDecimalString } from "../../utils/money.js";
import { computeRate } from "./manager-dashboard-rules.js";

export function buildMetricScopeKey({ hotelId, unitId, roomTypeId }) {
    if (!hotelId && (unitId || roomTypeId)) {
        throw new Error("A hotel is required for unit or room type scopes");
    }
    if (unitId && roomTypeId) {
        return `hotel:${hotelId}|unit:${unitId}|type:${roomTypeId}`;
    }
    if (unitId) {
        return `hotel:${hotelId}|unit:${unitId}`;
    }
    if (roomTypeId) {
        return `hotel:${hotelId}|type:${roomTypeId}`;
    }
    return hotelId ? `hotel:${hotelId}` : "platform";
}

function makeEntry(scope) {
    return {
        ...scope,
        scopeKey: buildMetricScopeKey(scope),
        grossRevenue: new Decimal(0),
        platformCommission: new Decimal(0),
        serviceFeeRevenue: new Decimal(0),
        refundsAmount: new Decimal(0),
        reservationIds: new Set(),
        cancellationsCount: 0,
        noShowCount: 0,
        completedStays: 0,
        occupiedRooms: 0,
        physicalCapacity: 0,
    };
}

function getItemScopes({ hotelId, unitId, roomTypeId }) {
    return [
        {},
        { hotelId },
        { hotelId, unitId },
        { hotelId, roomTypeId },
        { hotelId, unitId, roomTypeId },
    ];
}

function getCapacityScopes(unit, roomTypeId = null) {
    if (roomTypeId) {
        return [
            { hotelId: unit.hotelId, roomTypeId },
            { hotelId: unit.hotelId, unitId: unit.id, roomTypeId },
        ];
    }
    return [
        {},
        { hotelId: unit.hotelId },
        { hotelId: unit.hotelId, unitId: unit.id },
    ];
}

function addReservationItem(entry, item) {
    if (REVENUE_ROOM_STATUSES.includes(item.status)) {
        entry.grossRevenue = entry.grossRevenue.plus(item.grossAmount);
        entry.platformCommission = entry.platformCommission.plus(
            item.platformCommission,
        );
        entry.serviceFeeRevenue = entry.serviceFeeRevenue.plus(item.serviceFee);
        entry.reservationIds.add(item.reservationId);
    }
    if (item.status === RESERVATION_ROOM_STATUSES.CANCELLED) {
        entry.cancellationsCount += 1;
    }
    if (item.status === RESERVATION_ROOM_STATUSES.NO_SHOW) {
        entry.noShowCount += 1;
    }
    if (item.status === RESERVATION_ROOM_STATUSES.COMPLETED) {
        entry.completedStays += 1;
    }
}

export function buildDailyMetricRows({
    date,
    hotels,
    roomTypes,
    units,
    reservationItems,
    soldNights,
    refunds,
}) {
    const night = zonedDateTimeToDate(
        dateToCalendarDate(date),
        "00:00",
        BUSINESS_TIME_ZONE,
    );
    const entries = new Map();
    const ensureEntry = (scope) => {
        const scopeKey = buildMetricScopeKey(scope);
        if (!entries.has(scopeKey)) {
            entries.set(scopeKey, makeEntry(scope));
        }
        return entries.get(scopeKey);
    };

    ensureEntry({});
    for (const { id: hotelId } of hotels) {
        ensureEntry({ hotelId });
    }
    for (const unit of units) {
        ensureEntry({ hotelId: unit.hotelId, unitId: unit.id });
        for (const room of unit.rooms) {
            ensureEntry({
                hotelId: unit.hotelId,
                unitId: unit.id,
                roomTypeId: room.roomTypeId,
            });
        }
    }
    for (const type of roomTypes) {
        ensureEntry({ hotelId: type.hotelId, roomTypeId: type.id });
    }

    for (const item of reservationItems) {
        const unit = item.room.unit;
        for (const scope of getItemScopes({
            hotelId: unit.hotelId,
            unitId: unit.id,
            roomTypeId: item.room.roomTypeId,
        })) {
            addReservationItem(ensureEntry(scope), item);
        }
    }

    for (const refund of refunds) {
        const room = refund.reservationRoom.room;
        const unit = room.unit;
        for (const scope of getItemScopes({
            hotelId: unit.hotelId,
            unitId: unit.id,
            roomTypeId: room.roomTypeId,
        })) {
            const entry = ensureEntry(scope);
            entry.refundsAmount = entry.refundsAmount.plus(refund.amount);
        }
    }

    for (const soldNight of soldNights) {
        const room = soldNight.reservationRoom.room;
        for (const scope of getItemScopes({
            hotelId: room.unit.hotelId,
            unitId: room.unitId,
            roomTypeId: room.roomTypeId,
        })) {
            ensureEntry(scope).occupiedRooms += 1;
        }
    }

    for (const unit of units) {
        const unitCapacity = countPhysicalCapacity(
            { rooms: unit.rooms, unitBlocks: unit.blocks },
            night,
        );
        for (const scope of getCapacityScopes(unit)) {
            ensureEntry(scope).physicalCapacity += unitCapacity;
        }
        const roomTypeIds = new Set(
            unit.rooms.map(({ roomTypeId }) => roomTypeId),
        );
        for (const roomTypeId of roomTypeIds) {
            const capacity = countPhysicalCapacity(
                {
                    unitBlocks: unit.blocks,
                    rooms: unit.rooms.filter(
                        (room) => room.roomTypeId === roomTypeId,
                    ),
                },
                night,
            );
            for (const scope of getCapacityScopes(unit, roomTypeId)) {
                ensureEntry(scope).physicalCapacity += capacity;
            }
        }
    }

    return [...entries.values()].map((entry) => ({
        date,
        scopeKey: entry.scopeKey,
        hotelId: entry.hotelId ?? null,
        unitId: entry.unitId ?? null,
        roomTypeId: entry.roomTypeId ?? null,
        grossRevenue: toDecimalString(entry.grossRevenue),
        netRevenue: toDecimalString(
            entry.grossRevenue.minus(entry.platformCommission),
        ),
        platformCommission: toDecimalString(entry.platformCommission),
        serviceFeeRevenue: toDecimalString(entry.serviceFeeRevenue),
        refundsAmount: toDecimalString(entry.refundsAmount),
        reservationsCount: entry.reservationIds.size,
        cancellationsCount: entry.cancellationsCount,
        noShowCount: entry.noShowCount,
        completedStays: entry.completedStays,
        occupancyRate: computeRate(
            Math.min(entry.occupiedRooms, entry.physicalCapacity),
            entry.physicalCapacity,
        ),
    }));
}
