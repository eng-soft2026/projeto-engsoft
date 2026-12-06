import { beforeEach, describe, expect, it } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { RESERVATION_EVENT_TYPES } from "../../src/modules/reservations/reservation-events.js";
import { reservationHoldService } from "../../src/services/reservation-hold-service.js";
import { createReservationService } from "../../src/services/reservation-service.js";
import { unitService } from "../../src/services/unit-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../src/utils/calendar-date.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    buildUnitInput,
    createDraftHotel,
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const ROOM_COUNT = 12;
const SOLD_THEN_BLOCKED_COUNT = 2;

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

function listRoomIds(rooms) {
    return rooms.map((room) => room.id);
}

describe("overbooking limits against MySQL and Redis (RN046-RN051, DT006)", () => {
    let owner;
    let customer;
    let unit;
    let rooms;
    let stay;
    let events;
    let service;

    async function setUnitPercent(percent) {
        await getPrisma().hotelUnit.update({
            where: { id: unit.id },
            data: { overbookingPercentage: percent },
        });
    }

    async function sell(roomIds) {
        const hold = await reservationHoldService.createHold(customer, {
            roomIds,
            ...stay,
        });
        return service.createReservation(customer, {
            holdId: hold.holdId,
            guests: roomIds.map((roomId) => buildGuest({ roomId })),
        });
    }

    async function blockRooms(roomIds) {
        await getPrisma().roomBlock.createMany({
            data: roomIds.map((roomId) => ({
                roomId,
                startAt: calendarDateToDate(stay.checkIn),
                endAt: calendarDateToDate(stay.checkOut),
                reason: "Manutenção",
                createdByUserId: owner.id,
            })),
        });
    }

    async function sellAndBlockFirstRooms() {
        const soldRoomIds = listRoomIds(
            rooms.slice(0, SOLD_THEN_BLOCKED_COUNT),
        );
        await sell(soldRoomIds);
        await blockRooms(soldRoomIds);
    }

    function listAlerts() {
        return events.filter(
            ({ type }) =>
                type === RESERVATION_EVENT_TYPES.OVERBOOKING_LIMIT_REACHED,
        );
    }

    function listStayNights() {
        return [stay.checkIn, addDays(stay.checkIn, 1)];
    }

    async function confirmAllReservations() {
        await getPrisma().reservationRoom.updateMany({
            data: { status: "CONFIRMED" },
        });
        await getPrisma().reservation.updateMany({
            data: { status: "CONFIRMED", holdExpiresAt: null },
        });
    }

    function findRoomsSoldTwiceOnSameNight() {
        return getPrisma().$queryRaw`
            SELECT rr.room_id AS roomId, n.stay_date AS stayDate
            FROM reservation_room_night n
            JOIN reservation_room rr ON rr.id = n.reservation_room_id
            WHERE rr.status IN ('CONFIRMED', 'PENDING_PAYMENT')
            GROUP BY rr.room_id, n.stay_date
            HAVING COUNT(*) > 1`;
    }

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        events = [];
        service = createReservationService({
            reservationEvents: {
                async publish(event) {
                    events.push(event);
                },
            },
        });
        owner = await createManager();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        const created = await createHotelWithUnit(owner);
        unit = created.unit;
        const roomType = await createRoomType(owner, created.hotel.id, {
            name: "Standard",
            maxGuests: 2,
        });
        rooms = [];
        for (let index = 0; index < ROOM_COUNT; index += 1) {
            rooms.push(
                await createRoom(owner, unit.id, roomType.id, {
                    number: String(101 + index),
                }),
            );
        }
        await getPrisma().hotel.update({
            where: { id: created.hotel.id },
            data: { status: HOTEL_STATUSES.PUBLISHED },
        });
        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        stay = { checkIn: addDays(today, 10), checkOut: addDays(today, 12) };
    });

    it("sells up to the physical capacity with 0% and refuses the limit plus one (RN048, RN050)", async () => {
        await setUnitPercent(0);
        await sellAndBlockFirstRooms();

        await sell(listRoomIds(rooms.slice(2, 9)));
        expect(listAlerts()).toHaveLength(0);

        const reaching = await sell([rooms[9].id]);
        expect(listAlerts()).toEqual([
            expect.objectContaining({
                unitId: unit.id,
                reservationId: reaching.reservation.id,
                nights: listStayNights(),
            }),
        ]);

        await expect(sell([rooms[10].id])).rejects.toMatchObject({
            code: ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
        });
        expect(await getPrisma().reservation.count()).toBe(3);
        expect(listAlerts()).toHaveLength(1);
    });

    it("sells 10% over the physical capacity and refuses the limit plus one (RN047, RN050)", async () => {
        await setUnitPercent(10);
        await sellAndBlockFirstRooms();

        await sell(listRoomIds(rooms.slice(2, 10)));
        expect(listAlerts()).toHaveLength(0);

        const reaching = await sell([rooms[10].id]);
        expect(listAlerts()).toEqual([
            expect.objectContaining({
                unitId: unit.id,
                reservationId: reaching.reservation.id,
                nights: listStayNights(),
            }),
        ]);

        await expect(sell([rooms[11].id])).rejects.toMatchObject({
            code: ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
        });
        expect(await getPrisma().reservation.count()).toBe(3);
    });

    it("alerts once when the limit is reached, even on a replayed hold (RN051)", async () => {
        await setUnitPercent(10);
        await sellAndBlockFirstRooms();
        await sell(listRoomIds(rooms.slice(2, 10)));
        const hold = await reservationHoldService.createHold(customer, {
            roomIds: [rooms[10].id],
            ...stay,
        });
        const input = {
            holdId: hold.holdId,
            guests: [buildGuest({ roomId: rooms[10].id })],
        };

        const first = await service.createReservation(customer, input);
        const replay = await service.createReservation(customer, input);

        expect(first.isCreated).toBe(true);
        expect(replay.isCreated).toBe(false);
        expect(listAlerts()).toHaveLength(1);
    });

    it("never sells a physical room twice under overbooking (DT006, RN049)", async () => {
        await setUnitPercent(10);
        await sellAndBlockFirstRooms();
        await sell(listRoomIds(rooms.slice(2, 10)));
        await confirmAllReservations();

        await expect(
            reservationHoldService.createHold(customer, {
                roomIds: [rooms[2].id],
                ...stay,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
        await expect(
            reservationHoldService.createHold(customer, {
                roomIds: [rooms[0].id],
                ...stay,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
        expect(await findRoomsSoldTwiceOnSameNight()).toEqual([]);
    });

    it("refuses a unit overbooking ceiling above 10% (RN047, RN127)", async () => {
        const hotel = await createDraftHotel(owner);

        expect(() => buildUnitInput({ overbookingPercentage: 11 })).toThrow(
            expect.objectContaining({ code: "VALIDATION_ERROR" }),
        );
        await expect(
            unitService.createUnit(owner, hotel.id, {
                ...buildUnitInput(),
                overbookingPercentage: 11,
            }),
        ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
        expect(
            await getPrisma().hotelUnit.count({ where: { hotelId: hotel.id } }),
        ).toBe(0);
    });
});
