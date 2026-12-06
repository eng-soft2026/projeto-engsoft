import {
    calendarDateToDate,
    dateToCalendarDate,
} from "../../utils/calendar-date.js";
import {
    evaluateUnitNights,
    isOverPhysicalCapacity,
} from "./unit-night-capacity.js";

export const ADMIN_DASHBOARD_WINDOW_DAYS = 30;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function shiftCalendarDate(value, days) {
    return dateToCalendarDate(
        new Date(calendarDateToDate(value).getTime() + days * MS_PER_DAY),
    );
}

export function resolveAdminDashboardWindows(today) {
    return {
        newUsers: {
            from: shiftCalendarDate(today, -ADMIN_DASHBOARD_WINDOW_DAYS),
            to: today,
        },
        overbooking: {
            from: today,
            to: shiftCalendarDate(today, ADMIN_DASHBOARD_WINDOW_DAYS),
        },
    };
}

export function listOverbookingAlerts({ units, soldNights, range }) {
    return evaluateUnitNights({ units, soldNights, range })
        .filter(isOverPhysicalCapacity)
        .map(({ unit, date, occupied, physicalCapacity }) => ({
            hotelId: unit.hotel.id,
            hotelName: unit.hotel.name,
            unitId: unit.id,
            unitName: unit.name,
            date,
            occupied,
            physicalCapacity,
        }))
        .sort(
            (left, right) =>
                left.date.localeCompare(right.date) ||
                left.hotelName.localeCompare(right.hotelName) ||
                left.unitName.localeCompare(right.unitName),
        );
}
