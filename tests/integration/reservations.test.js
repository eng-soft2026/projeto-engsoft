import { beforeEach, describe, expect, it } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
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

describe("reservation creation against MySQL and Redis", () => {
    let customer;
    let standardRoom;
    let suiteRoom;
    let stay;

    function holdRooms(roomIds) {
        return reservationHoldService.createHold(customer, {
            roomIds,
            ...stay,
        });
    }

    function buildInput(hold) {
        return {
            holdId: hold.holdId,
            guests: hold.roomIds.map((roomId) => buildGuest({ roomId })),
        };
    }

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        const owner = await createManager();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        const { hotel, unit } = await createHotelWithUnit(owner);
        const standard = await createRoomType(owner, hotel.id, {
            name: "Standard",
            maxGuests: 2,
        });
        const suite = await createRoomType(owner, hotel.id, {
            name: "Suíte",
            maxGuests: 4,
        });
        standardRoom = await createRoom(owner, unit.id, standard.id, {
            number: "101",
        });
        suiteRoom = await createRoom(owner, unit.id, suite.id, {
            number: "201",
        });
        await getPrisma().hotel.update({
            where: { id: hotel.id },
            data: { status: HOTEL_STATUSES.PUBLISHED },
        });
        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        stay = { checkIn: addDays(today, 10), checkOut: addDays(today, 12) };
    });

    it("stores the reservation, its rooms, nights and guests in one transaction", async () => {
        const hold = await holdRooms([standardRoom.id, suiteRoom.id]);

        const { reservation, isCreated } =
            await reservationService.createReservation(
                customer,
                buildInput(hold),
            );

        expect(isCreated).toBe(true);
        const stored = await getPrisma().reservation.findUnique({
            where: { id: reservation.id },
            include: { rooms: { include: { nights: true, guests: true } } },
        });
        expect(stored.holdId).toBe(hold.holdId);
        expect(stored.status).toBe("PENDING_PAYMENT");
        expect(stored.holdExpiresAt.toISOString()).toBe(hold.expiresAt);
        expect(stored.rooms).toHaveLength(2);
        expect(stored.rooms.every((room) => room.nights.length === 2)).toBe(
            true,
        );
        expect(stored.rooms.every((room) => room.guests.length === 1)).toBe(
            true,
        );
    });

    it("rolls back everything when a room is no longer available", async () => {
        const hold = await holdRooms([standardRoom.id, suiteRoom.id]);
        await getPrisma().room.update({
            where: { id: suiteRoom.id },
            data: { status: "MAINTENANCE" },
        });

        await expect(
            reservationService.createReservation(customer, buildInput(hold)),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
        expect(await getPrisma().reservation.count()).toBe(0);
        expect(await getPrisma().reservationRoom.count()).toBe(0);
        expect(await getPrisma().guest.count()).toBe(0);
    });

    it("books a hold once when two requests race with it", async () => {
        const hold = await holdRooms([standardRoom.id]);
        const input = buildInput(hold);

        const results = await Promise.all([
            reservationService.createReservation(customer, input),
            reservationService.createReservation(customer, input),
        ]);

        expect(results.map((result) => result.reservation.id)).toEqual([
            results[0].reservation.id,
            results[0].reservation.id,
        ]);
        expect(await getPrisma().reservation.count()).toBe(1);
    });
});
