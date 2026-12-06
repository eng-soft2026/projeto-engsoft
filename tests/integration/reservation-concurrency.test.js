import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { reservationHoldService } from "../../src/services/reservation-hold-service.js";
import {
    createReservationService,
    reservationService,
} from "../../src/services/reservation-service.js";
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

const ROUNDS = 20;
const CONCURRENT_CUSTOMERS = 5;
const DAYS_PER_ROUND = 5;
const FIRST_CHECK_IN_OFFSET = 10;
const HOLD_TTL_MS = 15 * 60 * 1000;
const LOOP_TIMEOUT_MS = 120000;

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

function buildInput(holdId, roomIds) {
    return {
        holdId,
        guests: roomIds.map((roomId) => buildGuest({ roomId })),
    };
}

async function bookThroughHoldStore(customer, request) {
    const hold = await reservationHoldService.createHold(customer, request);
    return reservationService.createReservation(
        customer,
        buildInput(hold.holdId, hold.roomIds),
    );
}

function createHoldBypassingBooker(unitId) {
    const holds = new Map();
    const service = createReservationService({
        reservationHoldService: {
            async getActiveHold(user, holdId) {
                return holds.get(`${user.id}:${holdId}`);
            },
        },
    });
    return async function bookBypassingHoldStore(customer, request) {
        const roomIds = [...new Set(request.roomIds)].sort();
        const holdId = randomUUID();
        holds.set(`${customer.id}:${holdId}`, {
            holdId,
            unitId,
            roomIds,
            checkIn: request.checkIn,
            checkOut: request.checkOut,
            expiresAt: new Date(Date.now() + HOLD_TTL_MS).toISOString(),
        });
        return service.createReservation(customer, buildInput(holdId, roomIds));
    };
}

async function countConflictingRoomPairs() {
    const [row] = await getPrisma().$queryRaw`
        SELECT COUNT(*) AS conflicts
        FROM reservation_room first_room
        JOIN reservation first_reservation
            ON first_reservation.id = first_room.reservation_id
        JOIN reservation_room second_room
            ON second_room.room_id = first_room.room_id
            AND second_room.id < first_room.id
        JOIN reservation second_reservation
            ON second_reservation.id = second_room.reservation_id
        WHERE first_room.status <> 'CANCELLED'
            AND second_room.status <> 'CANCELLED'
            AND first_reservation.check_in < second_reservation.check_out
            AND first_reservation.check_out > second_reservation.check_in`;
    return Number(row.conflicts);
}

function splitOutcomes(results) {
    return {
        fulfilled: results.filter((result) => result.status === "fulfilled"),
        rejectedCodes: results
            .filter((result) => result.status === "rejected")
            .map((result) => result.reason?.code ?? result.reason),
    };
}

describe("reservation concurrency against MySQL and Redis (RNF017, DT006)", () => {
    let customers;
    let unit;
    let rooms;
    let today;

    function stayForRound(round, nights = 2, offset = 0) {
        const checkIn = addDays(
            today,
            FIRST_CHECK_IN_OFFSET + round * DAYS_PER_ROUND + offset,
        );
        return { checkIn, checkOut: addDays(checkIn, nights) };
    }

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        const owner = await createManager();
        customers = await Promise.all(
            Array.from({ length: CONCURRENT_CUSTOMERS }, () =>
                createUser({ role: USER_ROLES.CUSTOMER }),
            ),
        );
        let hotel;
        ({ hotel, unit } = await createHotelWithUnit(owner));
        const roomType = await createRoomType(owner, hotel.id, {
            name: "Standard",
            maxGuests: 2,
        });
        rooms = [];
        for (const number of ["101", "102", "103"]) {
            rooms.push(
                await createRoom(owner, unit.id, roomType.id, { number }),
            );
        }
        await getPrisma().hotel.update({
            where: { id: hotel.id },
            data: { status: HOTEL_STATUSES.PUBLISHED },
        });
        today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
    });

    describe.each([
        ["the Redis hold store", () => bookThroughHoldStore],
        ["the database transaction", () => createHoldBypassingBooker(unit.id)],
    ])("when %s is the gate", (_gate, createBooker) => {
        it(
            "books a room and nights once when many customers race for them",
            async () => {
                const book = createBooker();
                for (let round = 0; round < ROUNDS; round += 1) {
                    const stay = stayForRound(round);
                    const results = await Promise.allSettled(
                        customers.map((customer) =>
                            book(customer, {
                                roomIds: [rooms[0].id],
                                ...stay,
                            }),
                        ),
                    );

                    const { fulfilled, rejectedCodes } = splitOutcomes(results);
                    expect(fulfilled).toHaveLength(1);
                    expect(rejectedCodes).toEqual(
                        Array(CONCURRENT_CUSTOMERS - 1).fill(
                            ERROR_CODES.ROOM_NOT_AVAILABLE,
                        ),
                    );
                }
                expect(await getPrisma().reservation.count()).toBe(ROUNDS);
                expect(await countConflictingRoomPairs()).toBe(0);
            },
            LOOP_TIMEOUT_MS,
        );

        it(
            "books one of many requests whose rooms or nights partially intersect",
            async () => {
                const book = createBooker();
                const [first, second, third] = rooms.map((room) => room.id);
                for (let round = 0; round < ROUNDS; round += 1) {
                    const requests = [
                        { roomIds: [first, second], ...stayForRound(round) },
                        { roomIds: [second, third], ...stayForRound(round) },
                        { roomIds: [first, third], ...stayForRound(round) },
                        {
                            roomIds: [first, second, third],
                            ...stayForRound(round, 1, 1),
                        },
                        {
                            roomIds: [first, second],
                            ...stayForRound(round, 2, 1),
                        },
                    ];
                    const results = await Promise.allSettled(
                        requests.map((request, index) =>
                            book(customers[index], request),
                        ),
                    );

                    const { fulfilled, rejectedCodes } = splitOutcomes(results);
                    expect(fulfilled).toHaveLength(1);
                    expect(rejectedCodes).toEqual(
                        Array(requests.length - 1).fill(
                            ERROR_CODES.ROOM_NOT_AVAILABLE,
                        ),
                    );
                }
                expect(await getPrisma().reservation.count()).toBe(ROUNDS);
                expect(await countConflictingRoomPairs()).toBe(0);
            },
            LOOP_TIMEOUT_MS,
        );

        it(
            "keeps back-to-back stays on the same room booked at the same time",
            async () => {
                const book = createBooker();
                for (let round = 0; round < ROUNDS; round += 1) {
                    const before = stayForRound(round);
                    const after = {
                        checkIn: before.checkOut,
                        checkOut: addDays(before.checkOut, 2),
                    };
                    const results = await Promise.allSettled([
                        book(customers[0], {
                            roomIds: [rooms[0].id],
                            ...before,
                        }),
                        book(customers[1], {
                            roomIds: [rooms[0].id],
                            ...after,
                        }),
                    ]);

                    expect(splitOutcomes(results).rejectedCodes).toEqual([]);
                }
                expect(await getPrisma().reservation.count()).toBe(ROUNDS * 2);
                expect(await countConflictingRoomPairs()).toBe(0);
            },
            LOOP_TIMEOUT_MS,
        );
    });
});
