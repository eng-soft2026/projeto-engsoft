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
    let owner;
    let hotel;
    let unit;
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
        owner = await createManager();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        ({ hotel, unit } = await createHotelWithUnit(owner));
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

    it("shows a reservation only to its customer and its hotel managers", async () => {
        const hold = await holdRooms([standardRoom.id]);
        const { reservation } = await reservationService.createReservation(
            customer,
            buildInput(hold),
        );
        const otherCustomer = await createUser({
            role: USER_ROLES.CUSTOMER,
        });
        const otherManager = await createManager();

        const detail = await reservationService.getReservation(
            owner,
            reservation.id,
        );
        expect(detail).toMatchObject({
            id: reservation.id,
            unit: { id: unit.id },
            hotel: { id: hotel.id },
        });
        expect(detail.rooms[0].guests[0]).not.toHaveProperty("cpf");
        for (const user of [otherCustomer, otherManager]) {
            await expect(
                reservationService.getReservation(user, reservation.id),
            ).rejects.toMatchObject({
                code: ERROR_CODES.RESERVATION_NOT_FOUND,
            });
        }
        const ownList = await reservationService.listCustomerReservations(
            customer,
            { page: 1, pageSize: 20 },
        );
        expect(ownList.items.map(({ id }) => id)).toEqual([reservation.id]);
        const otherList = await reservationService.listCustomerReservations(
            otherCustomer,
            { page: 1, pageSize: 20 },
        );
        expect(otherList).toMatchObject({ items: [], total: 0 });
        await expect(
            reservationService.listHotelReservations(otherManager, hotel.id, {
                page: 1,
                pageSize: 20,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOTEL_NOT_FOUND });
    });

    it("filters the hotel reservations by unit, overlapping period and status", async () => {
        const hold = await holdRooms([standardRoom.id, suiteRoom.id]);
        const { reservation } = await reservationService.createReservation(
            customer,
            buildInput(hold),
        );

        async function listIds(filters) {
            const result = await reservationService.listHotelReservations(
                owner,
                hotel.id,
                { page: 1, pageSize: 20, ...filters },
            );
            return result.items.map(({ id }) => id);
        }

        const overlapping = {
            from: addDays(stay.checkIn, 1),
            to: addDays(stay.checkOut, 5),
        };
        const afterCheckOut = {
            from: stay.checkOut,
            to: addDays(stay.checkOut, 3),
        };
        expect(await listIds({})).toEqual([reservation.id]);
        expect(await listIds({ unitId: unit.id, ...overlapping })).toEqual([
            reservation.id,
        ]);
        expect(await listIds(afterCheckOut)).toEqual([]);
        expect(await listIds({ status: "CONFIRMED" })).toEqual([]);
        const result = await reservationService.listHotelReservations(
            owner,
            hotel.id,
            { page: 1, pageSize: 20 },
        );
        expect(result.items[0]).toMatchObject({ roomCount: 2 });
        expect(result.total).toBe(1);
    });

    it("cancels the rooms one at a time and stores who cancelled and why", async () => {
        const hold = await holdRooms([standardRoom.id, suiteRoom.id]);
        const { reservation } = await reservationService.createReservation(
            customer,
            buildInput(hold),
        );
        const [firstRoom, secondRoom] = reservation.rooms;
        const reason = "Mudança de planos";

        const partial = await reservationService.cancelReservationRoom(
            customer,
            reservation.id,
            { reservationRoomId: firstRoom.id, reason },
        );
        const repeated = await reservationService.cancelReservationRoom(
            owner,
            reservation.id,
            { reservationRoomId: firstRoom.id, reason },
        );
        const total = await reservationService.cancelReservationRoom(
            customer,
            reservation.id,
            { reservationRoomId: secondRoom.id, reason },
        );

        expect(partial.reservation.status).toBe("PARTIALLY_CANCELLED");
        expect(partial.cancellation).toMatchObject({
            isAlreadyCancelled: false,
            isRefundable: false,
            refundAmount: "0.00",
        });
        expect(repeated.cancellation.isAlreadyCancelled).toBe(true);
        expect(total.reservation.status).toBe("CANCELLED");
        const stored = await getPrisma().reservationRoom.findUnique({
            where: { id: firstRoom.id },
        });
        expect(stored).toMatchObject({
            status: "CANCELLED",
            cancellationReason: reason,
            cancelledByUserId: customer.id,
        });
        expect(stored.cancelledAt).toBeInstanceOf(Date);
    });
});
