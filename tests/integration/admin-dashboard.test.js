import { beforeEach, describe, expect, it } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { adminDashboardService } from "../../src/services/admin-dashboard-service.js";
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
    return { hotel, unit, room };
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
}

describe("admin dashboard against MySQL", () => {
    let owner;
    let published;
    let stay;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createManager();
        const customer = await createUser({ role: USER_ROLES.CUSTOMER });
        published = await createPublishedHotelWithRoom(owner);
        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        stay = { checkIn: addDays(today, 5), checkOut: addDays(today, 6) };
        await bookConfirmed(customer, published.room.id, stay);
    });

    it("counts hotels by status and lists no alert without excess", async () => {
        const dashboard = await adminDashboardService.getDashboard();

        expect(dashboard.hotels.published).toBe(1);
        expect(dashboard.users.newManagers).toBeGreaterThanOrEqual(1);
        expect(dashboard.users.newCustomers).toBeGreaterThanOrEqual(1);
        expect(dashboard.overbooking.alerts).toEqual([]);
    });

    it("alerts a room blocked after the sale", async () => {
        await getPrisma().roomBlock.create({
            data: {
                roomId: published.room.id,
                startAt: calendarDateToDate(stay.checkIn),
                endAt: calendarDateToDate(stay.checkOut),
                reason: "Manutenção",
                createdByUserId: owner.id,
            },
        });

        const dashboard = await adminDashboardService.getDashboard();

        expect(dashboard.overbooking.alerts).toEqual([
            {
                hotelId: published.hotel.id,
                hotelName: published.hotel.name,
                unitId: published.unit.id,
                unitName: published.unit.name,
                date: stay.checkIn,
                occupied: 1,
                physicalCapacity: 0,
            },
        ]);
    });
});
