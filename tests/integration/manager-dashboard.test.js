import { beforeEach, describe, expect, it } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { managerDashboardService } from "../../src/services/manager-dashboard-service.js";
import { reservationHoldService } from "../../src/services/reservation-hold-service.js";
import { reservationService } from "../../src/services/reservation-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../src/utils/calendar-date.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

async function createPublishedHotelWithRoom(owner) {
    const { hotel, unit } = await createHotelWithUnit(owner);
    const roomType = await createRoomType(owner, hotel.id, {
        name: "Standard",
        maxGuests: 2,
    });
    const room = await createRoom(owner, unit.id, roomType.id, {
        number: "101",
    });
    await getPrisma().hotel.update({
        where: { id: hotel.id },
        data: { status: HOTEL_STATUSES.PUBLISHED },
    });
    return { hotel, unit, roomType, room };
}

async function bookConfirmed(customer, roomId, stay) {
    const hold = await reservationHoldService.createHold(customer, {
        roomIds: [roomId],
        ...stay,
    });
    const { reservation } = await reservationService.createReservation(
        customer,
        { holdId: hold.holdId, guests: [buildGuest({ roomId })] },
    );
    await getPrisma().reservationRoom.updateMany({
        where: { reservationId: reservation.id },
        data: { status: "CONFIRMED" },
    });
    await getPrisma().reservation.update({
        where: { id: reservation.id },
        data: { status: "CONFIRMED", holdExpiresAt: null },
    });
    return reservation;
}

describe("manager dashboard against MySQL", () => {
    let owner;
    let otherOwner;
    let mine;
    let theirs;
    let period;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createManager();
        otherOwner = await createManager();
        const customer = await createUser({ role: USER_ROLES.CUSTOMER });
        mine = await createPublishedHotelWithRoom(owner);
        theirs = await createPublishedHotelWithRoom(otherOwner);
        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        const stay = {
            checkIn: addDays(today, 10),
            checkOut: addDays(today, 12),
        };
        period = { from: stay.checkIn, to: addDays(stay.checkIn, 5) };
        await bookConfirmed(customer, mine.room.id, stay);
        await bookConfirmed(customer, theirs.room.id, stay);
        await bookConfirmed(customer, theirs.room.id, {
            checkIn: stay.checkOut,
            checkOut: addDays(stay.checkOut, 1),
        });
    });

    it("counts only the hotels of the manager", async () => {
        const dashboard = await managerDashboardService.getDashboard(
            owner,
            period,
        );

        expect(dashboard.reservations.count).toBe(1);
        expect(dashboard.occupancy.soldNights).toBe(2);
        expect(dashboard.occupancy.availableNights).toBe(5);
        expect(dashboard.topRooms.map((room) => room.roomId)).toEqual([
            mine.room.id,
        ]);
        expect(dashboard.overbooking.alerts).toEqual([]);
    });

    it("applies the hotel, unit and room type filters together", async () => {
        const dashboard = await managerDashboardService.getDashboard(
            otherOwner,
            {
                ...period,
                hotelId: theirs.hotel.id,
                unitId: theirs.unit.id,
                roomTypeId: theirs.roomType.id,
            },
        );

        expect(dashboard.reservations.count).toBe(2);
        expect(dashboard.occupancy.soldNights).toBe(3);
    });

    it("refuses a hotel of another manager with 404", async () => {
        await expect(
            managerDashboardService.getDashboard(owner, {
                ...period,
                hotelId: theirs.hotel.id,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
    });
});
