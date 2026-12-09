import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../../constants/reservation-statuses.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
    zonedDateTimeToDate,
} from "../../utils/calendar-date.js";
import { createDeterministicUuid } from "../../utils/deterministic-uuid.js";
import { dateToTimeOfDay } from "../../utils/time-of-day.js";

const MS_PER_HOUR = 60 * 60 * 1000;

export const CHECKIN_REMINDER_LEAD_HOURS = 48;

export const CHECKIN_REMINDER_NOTIFICATION_TYPE = "CHECKIN_REMINDER";

export const REMINDABLE_RESERVATION_STATUSES = Object.freeze([
    RESERVATION_STATUSES.CONFIRMED,
    RESERVATION_STATUSES.PARTIALLY_CANCELLED,
]);

export const REMINDABLE_ROOM_STATUS = RESERVATION_ROOM_STATUSES.CONFIRMED;

const LEAD_TIME_MS = CHECKIN_REMINDER_LEAD_HOURS * MS_PER_HOUR;

export function resolveReminderCheckInRange(now, timeZone) {
    return {
        from: calendarDateToDate(getCalendarDateInTimeZone(now, timeZone)),
        to: calendarDateToDate(
            getCalendarDateInTimeZone(
                new Date(now.getTime() + LEAD_TIME_MS),
                timeZone,
            ),
        ),
    };
}

export function resolveCheckInInstant(checkIn, checkInTime, timeZone) {
    return zonedDateTimeToDate(
        dateToCalendarDate(checkIn),
        dateToTimeOfDay(checkInTime),
        timeZone,
    );
}

export function isCheckInReminderDue(checkInInstant, now) {
    const msUntilCheckIn = checkInInstant.getTime() - now.getTime();
    return msUntilCheckIn > 0 && msUntilCheckIn <= LEAD_TIME_MS;
}

export function buildCheckInReminderIds(reservationId) {
    return {
        notificationId: createDeterministicUuid(
            reservationId,
            "checkin-reminder",
            "notification",
        ),
        emailJobId: createDeterministicUuid(
            reservationId,
            "checkin-reminder",
            "email",
        ),
    };
}
