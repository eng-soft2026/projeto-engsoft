import { beforeEach, describe, expect, it } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { adminAnalyticsService } from "../../src/services/admin-analytics-service.js";
import { analyticsService } from "../../src/services/analytics-service.js";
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

async function createPublishedHotelWithRoom(
    owner,
    { withSecondRoom = false } = {},
) {
    const { hotel, unit } = await createHotelWithUnit(owner);
    const roomType = await createRoomType(owner, hotel.id, {
        name: "Standard",
        maxGuests: 2,
        ...(withSecondRoom ? { defaultPrice: "100.09" } : {}),
    });
    const room = await createRoom(owner, unit.id, roomType.id, {
        number: "101",
    });
    const secondRoom = withSecondRoom
        ? await createRoom(owner, unit.id, roomType.id, { number: "102" })
        : null;
    await getPrisma().hotel.update({
        where: { id: hotel.id },
        data: { status: HOTEL_STATUSES.PUBLISHED },
    });
    return { hotel, unit, roomType, room, secondRoom };
}

async function bookConfirmed(customer, roomIds, stay) {
    const hold = await reservationHoldService.createHold(customer, {
        roomIds,
        ...stay,
    });
    const { reservation } = await reservationService.createReservation(
        customer,
        {
            holdId: hold.holdId,
            guests: roomIds.map((roomId) => buildGuest({ roomId })),
        },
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
        await bookConfirmed(customer, [mine.room.id], stay);
        await bookConfirmed(customer, [theirs.room.id], stay);
        await bookConfirmed(customer, [theirs.room.id], {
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

    it("reports multi-room revenue and capacity for the filtered hotel", async () => {
        const customer = await createUser({ role: USER_ROLES.CUSTOMER });
        const { hotel, unit, roomType, room, secondRoom } =
            await createPublishedHotelWithRoom(owner, { withSecondRoom: true });
        const from = period.from;
        const to = addDays(from, 1);
        const reservation = await bookConfirmed(
            customer,
            [room.id, secondRoom.id],
            { checkIn: from, checkOut: to },
        );
        await bookConfirmed(customer, [room.id], {
            checkIn: to,
            checkOut: addDays(to, 1),
        });

        const prisma = getPrisma();
        const items = await prisma.reservationRoom.findMany({
            where: { reservationId: reservation.id },
            select: { id: true, roomId: true },
        });
        await prisma.review.createMany({
            data: items.map((item) => ({
                reservationRoomId: item.id,
                userId: customer.id,
                overallScore: item.roomId === room.id ? 5 : 1,
                comment: "Avaliação de teste",
                isHidden: item.roomId !== room.id,
            })),
        });
        await prisma.roomBlock.create({
            data: {
                roomId: secondRoom.id,
                startAt: calendarDateToDate(from),
                endAt: calendarDateToDate(to),
                reason: "Manutenção",
                createdByUserId: owner.id,
            },
        });

        const filters = {
            hotelId: hotel.id,
            unitId: unit.id,
            roomTypeId: roomType.id,
        };
        const analytics = await analyticsService.getAnalytics(owner, {
            ...filters,
            from,
            to,
        });

        expect(analytics.filters).toEqual(filters);
        expect(analytics.reservations).toEqual({
            count: 1,
            cancellations: 0,
            noShows: 0,
        });
        expect(analytics.revenue).toEqual({
            grossAmount: "200.18",
            platformCommission: "20.00",
            netAmount: "180.18",
            averageTicket: "200.18",
        });
        expect(analytics.occupancy).toEqual({
            soldNights: 2,
            availableNights: 1,
            rate: "200.00",
        });
        expect(analytics.overbooking.alerts).toEqual([
            {
                unitId: unit.id,
                unitName: unit.name,
                date: from,
                occupied: 2,
                physicalCapacity: 1,
            },
        ]);
        expect(analytics.topRooms).toHaveLength(2);
        expect(analytics.reviews).toEqual({ average: 5, count: 1 });

        const empty = await analyticsService.getAnalytics(owner, {
            ...filters,
            from: addDays(to, 1),
            to: addDays(to, 2),
        });
        expect(empty.revenue.averageTicket).toBe("0.00");
        expect(empty.reviews).toEqual({ average: 5, count: 1 });
    });

    it("reports global and per-hotel analytics from the same reservations", async () => {
        const { global, byHotel } = await adminAnalyticsService.getAnalytics(
            { role: USER_ROLES.ADMIN },
            period,
        );

        expect(global.reservations.count).toBe(3);
        expect(global.revenue).toEqual({
            grossAmount: "1250.00",
            platformCommission: "125.00",
            serviceFee: "125.00",
            netAmount: "1125.00",
            averageTicket: "416.66",
        });
        expect(global.occupancy).toEqual({
            soldNights: 5,
            availableNights: 10,
            rate: "50.00",
        });
        expect(global.refunds).toBeNull();
        expect(byHotel).toHaveLength(2);
        expect(byHotel).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    hotelId: mine.hotel.id,
                    reservations: { count: 1, cancellations: 0, noShows: 0 },
                    refunds: null,
                }),
                expect.objectContaining({
                    hotelId: theirs.hotel.id,
                    reservations: { count: 2, cancellations: 0, noShows: 0 },
                    refunds: null,
                }),
            ]),
        );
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
