import {
    addDays,
    addMonths,
    eachDayOfInterval,
    endOfMonth,
    endOfWeek,
    format,
    isValid,
    parse,
    startOfMonth,
    startOfWeek,
    subDays,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { ROOM_STATUSES } from "../../constants/room-statuses.js";

export const CALENDAR_DAY_STATES = Object.freeze({
    FREE: "FREE",
    RESERVED: "RESERVED",
    BLOCKED: "BLOCKED",
});

export const DAYS_PER_WEEK = 7;

const MONTH_FORMAT = "yyyy-MM";
const DATE_FORMAT = "yyyy-MM-dd";
const MONTH_PATTERN = /^\d{4}-\d{2}$/;
const WEEK_OPTIONS = Object.freeze({ weekStartsOn: 0 });

function parseMonth(month) {
    return parse(month, MONTH_FORMAT, new Date(2000, 0, 1));
}

function parseDate(value) {
    return parse(value, DATE_FORMAT, new Date(2000, 0, 1));
}

function formatDate(date) {
    return format(date, DATE_FORMAT);
}

function isWithin(date, startDate, endDate) {
    return date >= startDate && date < endDate;
}

export function isValidCalendarMonth(value) {
    return (
        typeof value === "string" &&
        MONTH_PATTERN.test(value) &&
        isValid(parseMonth(value)) &&
        format(parseMonth(value), MONTH_FORMAT) === value
    );
}

export function getCalendarMonth(calendarDate) {
    return calendarDate.slice(0, 7);
}

export function shiftCalendarMonth(month, amount) {
    return format(addMonths(parseMonth(month), amount), MONTH_FORMAT);
}

export function formatCalendarMonthLabel(month) {
    return format(parseMonth(month), "MMMM 'de' yyyy", { locale: ptBR });
}

export function listWeekdayLabels() {
    const weekStart = startOfWeek(new Date(2000, 0, 1), WEEK_OPTIONS);
    return Array.from({ length: DAYS_PER_WEEK }, (_, index) =>
        format(addDays(weekStart, index), "EEEEEE", { locale: ptBR }),
    );
}

export function getCalendarGridRange(month) {
    const monthStart = parseMonth(month);
    const gridStart = startOfWeek(monthStart, WEEK_OPTIONS);
    const gridEnd = endOfWeek(endOfMonth(monthStart), WEEK_OPTIONS);
    return {
        month,
        from: formatDate(gridStart),
        to: formatDate(addDays(gridEnd, 1)),
    };
}

function isRoomOutOfOperation(room) {
    return (
        room.status !== ROOM_STATUSES.AVAILABLE ||
        room.isRoomTypeActive === false
    );
}

function findReservation(reservations, roomId, date) {
    return reservations.find(
        (reservation) =>
            reservation.roomId === roomId &&
            isWithin(date, reservation.checkIn, reservation.checkOut),
    );
}

function findBlock(blocks, date) {
    return blocks.find((block) =>
        isWithin(date, block.startDate, block.endDate),
    );
}

function resolveRoomDay(room, date, occupancy) {
    const reservation = findReservation(occupancy.reservations, room.id, date);
    if (reservation) {
        return {
            roomId: room.id,
            state: CALENDAR_DAY_STATES.RESERVED,
            reservationCode: reservation.reservationCode,
        };
    }
    const roomBlocks = occupancy.roomBlocks.filter(
        (block) => block.roomId === room.id,
    );
    const block =
        findBlock(occupancy.unitBlocks, date) ?? findBlock(roomBlocks, date);
    if (block) {
        return {
            roomId: room.id,
            state: CALENDAR_DAY_STATES.BLOCKED,
            blockReason: block.reason,
        };
    }
    if (isRoomOutOfOperation(room)) {
        return { roomId: room.id, state: CALENDAR_DAY_STATES.BLOCKED };
    }
    return { roomId: room.id, state: CALENDAR_DAY_STATES.FREE };
}

function countStates(roomDays) {
    const counts = { FREE: 0, RESERVED: 0, BLOCKED: 0 };
    for (const roomDay of roomDays) {
        counts[roomDay.state] += 1;
    }
    return counts;
}

export function buildCalendarDays(range, occupancy) {
    const monthStart = startOfMonth(parseMonth(range.month));
    const dates = eachDayOfInterval({
        start: parseDate(range.from),
        end: subDays(parseDate(range.to), 1),
    });
    return dates.map((date) => {
        const calendarDate = formatDate(date);
        const rooms = occupancy.rooms.map((room) =>
            resolveRoomDay(room, calendarDate, occupancy),
        );
        return {
            date: calendarDate,
            dayOfMonth: date.getDate(),
            isCurrentMonth: date.getMonth() === monthStart.getMonth(),
            isToday: calendarDate === occupancy.today,
            rooms,
            counts: countStates(rooms),
        };
    });
}

export function groupCalendarWeeks(days) {
    const weeks = [];
    for (let index = 0; index < days.length; index += DAYS_PER_WEEK) {
        weeks.push(days.slice(index, index + DAYS_PER_WEEK));
    }
    return weeks;
}
