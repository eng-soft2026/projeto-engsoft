import { beforeEach, describe, expect, it } from "vitest";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../../src/constants/reservation-statuses.js";
import { ROOM_STATUSES } from "../../src/constants/room-statuses.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { transactionRunner } from "../../src/lib/transaction.js";
import { availabilityRepository } from "../../src/repositories/availability-repository.js";
import { availabilityService } from "../../src/services/availability-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
} from "../../src/utils/calendar-date.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const MS_PER_HOUR = 60 * 60 * 1000;
const MONEY_ZERO = "0.00";

function range(checkIn, checkOut) {
    return {
        checkIn: calendarDateToDate(checkIn),
        checkOut: calendarDateToDate(checkOut),
    };
}

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

const STAY = range("2027-03-10", "2027-03-12");
let reservationSequence = 0;

async function createReservation(userId, roomId, stay, overrides = {}) {
    reservationSequence += 1;
    const {
        status = RESERVATION_STATUSES.CONFIRMED,
        roomStatus = RESERVATION_ROOM_STATUSES.CONFIRMED,
        holdExpiresAt = null,
    } = overrides;
    return getPrisma().reservation.create({
        data: {
            userId,
            code: `TEST-${reservationSequence}`,
            checkIn: stay.checkIn,
            checkOut: stay.checkOut,
            status,
            subtotalAmount: MONEY_ZERO,
            discountAmount: MONEY_ZERO,
            grossAmount: MONEY_ZERO,
            serviceFee: MONEY_ZERO,
            platformCommission: MONEY_ZERO,
            totalAmount: MONEY_ZERO,
            holdExpiresAt,
            rooms: {
                create: {
                    roomId,
                    roomTypeNameSnapshot: "Standard",
                    roomNumberSnapshot: "101",
                    unitNameSnapshot: "Unidade",
                    basePriceSnapshot: MONEY_ZERO,
                    subtotalAmount: MONEY_ZERO,
                    discountAmount: MONEY_ZERO,
                    grossAmount: MONEY_ZERO,
                    serviceFee: MONEY_ZERO,
                    platformCommission: MONEY_ZERO,
                    totalPrice: MONEY_ZERO,
                    status: roomStatus,
                },
            },
        },
    });
}

describe("availability against MySQL", () => {
    let owner;
    let unit;
    let room;
    let otherRoom;

    function findUnavailable(stay = STAY, options = {}) {
        return availabilityRepository.findUnavailableRoomIds(
            { unitId: unit.id },
            stay,
            { now: new Date(), ...options },
        );
    }

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createManager();
        const created = await createHotelWithUnit(owner);
        unit = created.unit;
        const roomType = await createRoomType(owner, created.hotel.id, {
            maxGuests: 2,
        });
        room = await createRoom(owner, unit.id, roomType.id, { number: "101" });
        otherRoom = await createRoom(owner, unit.id, roomType.id, {
            number: "102",
        });
        await getPrisma().hotel.update({
            where: { id: created.hotel.id },
            data: { status: HOTEL_STATUSES.PUBLISHED },
        });
    });

    it("treats a room without reservations or blocks as free", async () => {
        expect(await findUnavailable()).toEqual([]);
    });

    it("treats a confirmed overlapping reservation as unavailable", async () => {
        await createReservation(
            owner.id,
            room.id,
            range("2027-03-11", "2027-03-14"),
        );

        expect(await findUnavailable()).toEqual([room.id]);
    });

    it("allows back-to-back reservations on both sides", async () => {
        await createReservation(
            owner.id,
            room.id,
            range("2027-03-08", "2027-03-10"),
        );
        await createReservation(
            owner.id,
            room.id,
            range("2027-03-12", "2027-03-15"),
        );

        expect(await findUnavailable()).toEqual([]);
    });

    it("ignores cancelled reservation rooms", async () => {
        await createReservation(owner.id, room.id, STAY, {
            roomStatus: RESERVATION_ROOM_STATUSES.CANCELLED,
        });

        expect(await findUnavailable()).toEqual([]);
    });

    it("treats an active hold as unavailable and an expired one as free", async () => {
        const now = new Date();
        await createReservation(owner.id, room.id, STAY, {
            status: RESERVATION_STATUSES.PENDING_PAYMENT,
            roomStatus: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
            holdExpiresAt: new Date(now.getTime() + MS_PER_HOUR),
        });
        await createReservation(owner.id, otherRoom.id, STAY, {
            status: RESERVATION_STATUSES.PENDING_PAYMENT,
            roomStatus: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
            holdExpiresAt: new Date(now.getTime() - MS_PER_HOUR),
        });

        expect(await findUnavailable()).toEqual([room.id]);
    });

    it("treats a room in maintenance as unavailable", async () => {
        await getPrisma().room.update({
            where: { id: room.id },
            data: { status: ROOM_STATUSES.MAINTENANCE },
        });

        expect(await findUnavailable()).toEqual([room.id]);
    });

    it("treats an overlapping room block as unavailable, a touching one as free", async () => {
        await getPrisma().roomBlock.createMany({
            data: [
                {
                    roomId: room.id,
                    startAt: calendarDateToDate("2027-03-11"),
                    endAt: calendarDateToDate("2027-03-12"),
                    reason: "Pintura",
                    createdByUserId: owner.id,
                },
                {
                    roomId: otherRoom.id,
                    startAt: calendarDateToDate("2027-03-12"),
                    endAt: calendarDateToDate("2027-03-13"),
                    reason: "Pintura",
                    createdByUserId: owner.id,
                },
            ],
        });

        expect(await findUnavailable()).toEqual([room.id]);
    });

    it("treats every room of a blocked unit as unavailable", async () => {
        await getPrisma().unitBlock.create({
            data: {
                unitId: unit.id,
                startAt: calendarDateToDate("2027-03-09"),
                endAt: calendarDateToDate("2027-03-11"),
                reason: "Reforma",
                createdByUserId: owner.id,
            },
        });

        const unavailable = await findUnavailable();

        expect([...unavailable].sort()).toEqual([room.id, otherRoom.id].sort());
    });

    it("lists the free rooms of a public unit through the service", async () => {
        const checkIn = addDays(dateToCalendarDate(new Date()), 7);
        const checkOut = addDays(checkIn, 2);
        await createReservation(owner.id, room.id, range(checkIn, checkOut));

        const result = await availabilityService.listAvailableRooms({
            unitId: unit.id,
            checkIn,
            checkOut,
            guests: 2,
        });

        expect(result.rooms.map((free) => free.id)).toEqual([otherRoom.id]);
    });

    it("lists no room for more guests than the type holds", async () => {
        const checkIn = addDays(dateToCalendarDate(new Date()), 7);

        const result = await availabilityService.listAvailableRooms({
            unitId: unit.id,
            checkIn,
            checkOut: addDays(checkIn, 1),
            guests: 3,
        });

        expect(result.rooms).toEqual([]);
    });

    it("revalidates inside a transaction and ignores the caller's own hold", async () => {
        const hold = await createReservation(owner.id, room.id, STAY, {
            status: RESERVATION_STATUSES.PENDING_PAYMENT,
            roomStatus: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
            holdExpiresAt: new Date(Date.now() + MS_PER_HOUR),
        });

        await expect(
            transactionRunner.run((client) =>
                availabilityService.assertRoomsAvailable(
                    [room.id],
                    STAY,
                    client,
                ),
            ),
        ).rejects.toMatchObject({ code: "ROOM_NOT_AVAILABLE" });
        await expect(
            transactionRunner.run((client) =>
                availabilityService.assertRoomsAvailable(
                    [room.id, otherRoom.id],
                    STAY,
                    client,
                    { excludeReservationId: hold.id },
                ),
            ),
        ).resolves.toBeUndefined();
    });

    it.each([
        ["ends on the existing check-in", "2027-03-08", "2027-03-10", false],
        ["overlaps the existing start", "2027-03-08", "2027-03-11", true],
        ["is contained in the existing stay", "2027-03-11", "2027-03-12", true],
        ["is identical to the existing stay", "2027-03-10", "2027-03-13", true],
        ["contains the existing stay", "2027-03-09", "2027-03-14", true],
        ["overlaps the existing end", "2027-03-12", "2027-03-15", true],
        ["starts on the existing check-out", "2027-03-13", "2027-03-15", false],
    ])(
        "against a confirmed 10-13 stay, a search that %s finds the room taken: %s",
        async (name, checkIn, checkOut, isTaken) => {
            await createReservation(
                owner.id,
                room.id,
                range("2027-03-10", "2027-03-13"),
            );

            expect(await findUnavailable(range(checkIn, checkOut))).toEqual(
                isTaken ? [room.id] : [],
            );
        },
    );

    it.each([
        ["inactive", { isActive: false, status: ROOM_STATUSES.INACTIVE }],
        ["unavailable", { status: ROOM_STATUSES.UNAVAILABLE }],
        ["blocked by status", { status: ROOM_STATUSES.BLOCKED }],
    ])("treats a %s room as unavailable", async (name, data) => {
        await getPrisma().room.update({ where: { id: room.id }, data });

        expect(await findUnavailable()).toEqual([room.id]);
    });

    it("treats the rooms of an inactive room type as unavailable", async () => {
        const [stored] = await getPrisma().room.findMany({
            where: { id: room.id },
            select: { roomTypeId: true },
        });
        await getPrisma().roomType.update({
            where: { id: stored.roomTypeId },
            data: { isActive: false },
        });

        expect([...(await findUnavailable())].sort()).toEqual(
            [room.id, otherRoom.id].sort(),
        );
    });

    it("treats a pending payment without hold as free", async () => {
        await createReservation(owner.id, room.id, STAY, {
            status: RESERVATION_STATUSES.PENDING_PAYMENT,
            roomStatus: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
            holdExpiresAt: null,
        });

        expect(await findUnavailable()).toEqual([]);
    });

    it.each([
        RESERVATION_ROOM_STATUSES.COMPLETED,
        RESERVATION_ROOM_STATUSES.NO_SHOW,
    ])("ignores a %s reservation room", async (roomStatus) => {
        await createReservation(owner.id, room.id, STAY, { roomStatus });

        expect(await findUnavailable()).toEqual([]);
    });

    it("keeps one cancelled room of a reservation free and the other taken", async () => {
        await createReservation(owner.id, room.id, STAY, {
            roomStatus: RESERVATION_ROOM_STATUSES.CANCELLED,
        });
        await createReservation(owner.id, otherRoom.id, STAY);

        expect(await findUnavailable()).toEqual([otherRoom.id]);
    });

    it("frees the unit after a touching unit block", async () => {
        await getPrisma().unitBlock.create({
            data: {
                unitId: unit.id,
                startAt: calendarDateToDate("2027-03-08"),
                endAt: calendarDateToDate("2027-03-10"),
                reason: "Reforma",
                createdByUserId: owner.id,
            },
        });

        expect(await findUnavailable()).toEqual([]);
    });

    it("does not let a block of another unit take this unit's rooms", async () => {
        const other = await createHotelWithUnit(owner);
        await getPrisma().unitBlock.create({
            data: {
                unitId: other.unit.id,
                startAt: STAY.checkIn,
                endAt: STAY.checkOut,
                reason: "Reforma",
                createdByUserId: owner.id,
            },
        });

        expect(await findUnavailable()).toEqual([]);
    });
});
