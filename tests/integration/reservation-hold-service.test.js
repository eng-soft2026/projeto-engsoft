import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { RESERVATION_HOLD } from "../../src/constants/reservation-hold.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { getRedis } from "../../src/lib/redis.js";
import { buildHoldKey } from "../../src/modules/reservations/hold-store.js";
import { createReservationHoldService } from "../../src/services/reservation-hold-service.js";
import { createReservationService } from "../../src/services/reservation-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../src/utils/calendar-date.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";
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

const HOLD_TTL_MS = RESERVATION_HOLD.ttlSeconds * 1000;
const CHECK_IN_OFFSET_DAYS = 20;
const SHORT_TTL_SECONDS = 1;
const EXPIRY_WAIT_MS = 5000;
const EXPIRY_POLL_MS = 100;
const NIGHT_KEY_PATTERN = `${RESERVATION_HOLD.nightKeyPrefix}:*`;
const HOLD_KEY_PATTERN = `${RESERVATION_HOLD.holdKeyPrefix}:*`;

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

async function listKeys(pattern) {
    const redis = await getRedis();
    return (await redis.keys(pattern)).sort();
}

async function listAllHoldKeys() {
    return [
        ...(await listKeys(NIGHT_KEY_PATTERN)),
        ...(await listKeys(HOLD_KEY_PATTERN)),
    ].sort();
}

async function findOrphanNightKeys() {
    const redis = await getRedis();
    const orphans = [];
    for (const nightKey of await listKeys(NIGHT_KEY_PATTERN)) {
        const holdId = await redis.get(nightKey);
        if (!holdId || !(await redis.exists(buildHoldKey(holdId)))) {
            orphans.push(nightKey);
        }
    }
    return orphans;
}

async function waitForNoHoldKeys() {
    const deadline = Date.now() + EXPIRY_WAIT_MS;
    while (Date.now() < deadline) {
        if ((await listAllHoldKeys()).length === 0) {
            return true;
        }
        await new Promise((resolve) => setTimeout(resolve, EXPIRY_POLL_MS));
    }
    return false;
}

function countNightKeys(roomIds, { checkIn, checkOut }) {
    const nights =
        (calendarDateToDate(checkOut).getTime() -
            calendarDateToDate(checkIn).getTime()) /
        (24 * 60 * 60 * 1000);
    return roomIds.length * nights;
}

describe("reservation hold service against Redis and MySQL (QA-11)", () => {
    let clock;
    let holdService;
    let customer;
    let otherCustomer;
    let rooms;
    let stay;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        const owner = await createManager();
        [customer, otherCustomer] = await Promise.all([
            createUser({ role: USER_ROLES.CUSTOMER }),
            createUser({ role: USER_ROLES.CUSTOMER }),
        ]);
        const { hotel, unit } = await createHotelWithUnit(owner);
        const roomType = await createRoomType(owner, hotel.id, {
            name: "Standard",
            maxGuests: 2,
        });
        rooms = [];
        for (const number of ["101", "102"]) {
            rooms.push(
                await createRoom(owner, unit.id, roomType.id, { number }),
            );
        }
        await getPrisma().hotel.update({
            where: { id: hotel.id },
            data: { status: HOTEL_STATUSES.PUBLISHED },
        });
        clock = createFakeClock(new Date());
        holdService = createReservationHoldService({ clock: clock.now });
        const checkIn = addDays(
            getCalendarDateInTimeZone(clock.now(), BUSINESS_TIME_ZONE),
            CHECK_IN_OFFSET_DAYS,
        );
        stay = { checkIn, checkOut: addDays(checkIn, 2) };
    });

    afterEach(async () => {
        expect(await findOrphanNightKeys()).toEqual([]);
    });

    it("creates a hold that ends 15 minutes later with every key under the TTL", async () => {
        const roomIds = rooms.map((room) => room.id);
        const startedAt = clock.now();

        const hold = await holdService.createHold(customer, {
            roomIds,
            ...stay,
        });

        expect(new Date(hold.expiresAt).getTime()).toBe(
            startedAt.getTime() + HOLD_TTL_MS,
        );
        const nightKeys = await listKeys(NIGHT_KEY_PATTERN);
        expect(nightKeys).toHaveLength(countNightKeys(roomIds, stay));
        const redis = await getRedis();
        for (const key of [...nightKeys, buildHoldKey(hold.holdId)]) {
            const ttl = await redis.ttl(key);
            expect(ttl).toBeGreaterThan(0);
            expect(ttl).toBeLessThanOrEqual(RESERVATION_HOLD.ttlSeconds);
        }
    });

    it("expires the hold at 15 minutes on the clock", async () => {
        const hold = await holdService.createHold(customer, {
            roomIds: [rooms[0].id],
            ...stay,
        });

        clock.advance({ minutes: 14, seconds: 59 });
        await expect(
            holdService.getActiveHold(customer, hold.holdId),
        ).resolves.toMatchObject({ holdId: hold.holdId });

        clock.advance({ seconds: 1 });
        await expect(
            holdService.getActiveHold(customer, hold.holdId),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOLD_EXPIRED });
    });

    it("drops every key when Redis expires the hold and frees the room", async () => {
        const shortHoldService = createReservationHoldService({
            ttlSeconds: SHORT_TTL_SECONDS,
        });
        const request = { roomIds: [rooms[0].id], ...stay };
        await shortHoldService.createHold(customer, request);

        expect(await waitForNoHoldKeys()).toBe(true);

        const hold = await shortHoldService.createHold(otherCustomer, request);
        expect(hold.roomIds).toEqual([rooms[0].id]);
        await shortHoldService.releaseHold(otherCustomer, hold.holdId);
        expect(await listAllHoldKeys()).toEqual([]);
    });

    it("keeps the original deadline when the customer retries after a failed attempt", async () => {
        const reservationService = createReservationService({
            reservationHoldService: holdService,
            clock: clock.now,
        });
        const hold = await holdService.createHold(customer, {
            roomIds: [rooms[0].id],
            ...stay,
        });

        clock.advance({ minutes: 10 });
        await expect(
            holdService.createHold(customer, {
                roomIds: [rooms[0].id],
                ...stay,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
        await expect(
            holdService.getActiveHold(customer, hold.holdId),
        ).resolves.toMatchObject({ expiresAt: hold.expiresAt });

        const input = {
            holdId: hold.holdId,
            guests: [buildGuest({ roomId: rooms[0].id })],
        };
        const first = await reservationService.createReservation(
            customer,
            input,
        );
        clock.advance({ minutes: 2 });
        const retry = await reservationService.createReservation(
            customer,
            input,
        );

        expect(retry.isCreated).toBe(false);
        expect(retry.reservation.id).toBe(first.reservation.id);
        const stored = await getPrisma().reservation.findUniqueOrThrow({
            where: { id: first.reservation.id },
            select: { holdExpiresAt: true },
        });
        expect(stored.holdExpiresAt.toISOString()).toBe(hold.expiresAt);
    });

    it("lets exactly one of two customers hold the same room", async () => {
        const request = { roomIds: [rooms[0].id], ...stay };

        const results = await Promise.allSettled([
            holdService.createHold(customer, request),
            holdService.createHold(otherCustomer, request),
        ]);

        const fulfilled = results.filter(
            (result) => result.status === "fulfilled",
        );
        const rejected = results.filter(
            (result) => result.status === "rejected",
        );
        expect(fulfilled).toHaveLength(1);
        expect(rejected.map((result) => result.reason.code)).toEqual([
            ERROR_CODES.ROOM_NOT_AVAILABLE,
        ]);
        expect(await listKeys(HOLD_KEY_PATTERN)).toEqual([
            buildHoldKey(fulfilled[0].value.holdId),
        ]);
    });

    it("writes nothing when one room of the request is already held", async () => {
        const firstHold = await holdService.createHold(otherCustomer, {
            roomIds: [rooms[1].id],
            ...stay,
        });
        const keysBefore = await listAllHoldKeys();

        await expect(
            holdService.createHold(customer, {
                roomIds: rooms.map((room) => room.id),
                ...stay,
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });

        expect(await listAllHoldKeys()).toEqual(keysBefore);
        await holdService.releaseHold(otherCustomer, firstHold.holdId);
        expect(await listAllHoldKeys()).toEqual([]);
    });

    it("releases the hold on request and frees the room for another customer", async () => {
        const request = { roomIds: [rooms[0].id], ...stay };
        const hold = await holdService.createHold(customer, request);

        await expect(
            holdService.releaseHold(otherCustomer, hold.holdId),
        ).rejects.toMatchObject({ code: ERROR_CODES.HOLD_NOT_FOUND });
        expect(await listKeys(HOLD_KEY_PATTERN)).toEqual([
            buildHoldKey(hold.holdId),
        ]);

        await expect(
            holdService.releaseHold(customer, hold.holdId),
        ).resolves.toEqual({ holdId: hold.holdId });
        expect(await listAllHoldKeys()).toEqual([]);

        const nextHold = await holdService.createHold(otherCustomer, request);
        await holdService.releaseHold(otherCustomer, nextHold.holdId);
        expect(await listAllHoldKeys()).toEqual([]);
    });
});
