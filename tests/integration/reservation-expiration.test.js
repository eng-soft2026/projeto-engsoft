import { beforeEach, describe, expect, it } from "vitest";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { transactionRunner } from "../../src/lib/transaction.js";
import { reservationRepository } from "../../src/repositories/reservation-repository.js";
import { reservationExpirationService } from "../../src/services/reservation-expiration-service.js";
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

const RACE_ROUNDS = 5;

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

function readReservation(id) {
    return getPrisma().reservation.findUnique({
        where: { id },
        include: { rooms: { orderBy: { roomNumberSnapshot: "asc" } } },
    });
}

function setDeadline(id, offsetMs) {
    return getPrisma().reservation.update({
        where: { id },
        data: { holdExpiresAt: new Date(Date.now() + offsetMs) },
    });
}

function confirmLikeWebhook(id) {
    return transactionRunner.run(async (client) => {
        await reservationRepository.lockForUpdate(id, client);
        const isConfirmed = await reservationRepository.updateStatusIfCurrent(
            id,
            "PENDING_PAYMENT",
            "CONFIRMED",
            client,
        );
        if (isConfirmed) {
            await reservationRepository.updateRoomsStatus(
                id,
                "PENDING_PAYMENT",
                "CONFIRMED",
                client,
            );
        }
        return isConfirmed;
    });
}

describe("reservation expiration against MySQL", () => {
    let customer;
    let rooms;
    let today;

    async function createPendingReservation(firstDay = 30) {
        const roomIds = rooms.map(({ id }) => id);
        const hold = await reservationHoldService.createHold(customer, {
            roomIds,
            checkIn: addDays(today, firstDay),
            checkOut: addDays(today, firstDay + 2),
        });
        const { reservation } = await reservationService.createReservation(
            customer,
            {
                holdId: hold.holdId,
                guests: roomIds.map((roomId) => buildGuest({ roomId })),
            },
        );
        return reservation;
    }

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        const owner = await createManager();
        const { hotel, unit } = await createHotelWithUnit(owner);
        const roomType = await createRoomType(owner, hotel.id);
        rooms = [
            await createRoom(owner, unit.id, roomType.id, { number: "101" }),
            await createRoom(owner, unit.id, roomType.id, { number: "102" }),
        ];
        await getPrisma().hotel.update({
            where: { id: hotel.id },
            data: { status: HOTEL_STATUSES.PUBLISHED },
        });
        today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
    });

    it("cancels the overdue reservation once and keeps its history", async () => {
        const { id } = await createPendingReservation();
        await setDeadline(id, -1000);

        expect(
            await reservationExpirationService.hasOverdueReservations(),
        ).toBe(true);
        expect(
            await reservationExpirationService.expireOverdueReservations(),
        ).toEqual({ expiredCount: 1 });

        const expired = await readReservation(id);
        expect(expired.status).toBe("CANCELLED");
        expect(expired.rooms).toHaveLength(2);
        for (const room of expired.rooms) {
            expect(room).toMatchObject({
                status: "CANCELLED",
                cancellationReason: "Prazo de pagamento expirado.",
                cancelledByUserId: null,
                cancelledAt: expect.any(Date),
            });
        }

        expect(
            await reservationExpirationService.hasOverdueReservations(),
        ).toBe(false);
        expect(
            await reservationExpirationService.expireOverdueReservations(),
        ).toEqual({ expiredCount: 0 });
        expect(await readReservation(id)).toEqual(expired);
    });

    it("does not touch a reservation inside the deadline nor a confirmed one", async () => {
        const pending = await createPendingReservation(30);
        const confirmed = await createPendingReservation(40);
        await confirmLikeWebhook(confirmed.id);
        await setDeadline(confirmed.id, -1000);

        expect(
            await reservationExpirationService.expireOverdueReservations(),
        ).toEqual({ expiredCount: 0 });

        expect((await readReservation(pending.id)).status).toBe(
            "PENDING_PAYMENT",
        );
        expect((await readReservation(confirmed.id)).status).toBe("CONFIRMED");
    });

    it("expires an unpaid reservation that already lost one room", async () => {
        const reservation = await createPendingReservation();
        await reservationService.cancelReservationRoom(
            customer,
            reservation.id,
            {
                reservationRoomId: reservation.rooms[0].id,
                reason: "Mudança de planos",
            },
        );
        await setDeadline(reservation.id, -1000);

        expect(
            await reservationExpirationService.expireOverdueReservations(),
        ).toEqual({ expiredCount: 1 });

        const expired = await readReservation(reservation.id);
        expect(expired.status).toBe("CANCELLED");
        expect(
            expired.rooms.map((room) => room.cancellationReason).sort(),
        ).toEqual(["Mudança de planos", "Prazo de pagamento expirado."]);
    });

    it("never mixes the result when payment and expiration race", async () => {
        for (let round = 0; round < RACE_ROUNDS; round += 1) {
            const { id } = await createPendingReservation(30 + round * 5);
            await setDeadline(id, -1000);

            const [isConfirmed, { expiredCount }] = await Promise.all([
                confirmLikeWebhook(id),
                reservationExpirationService.expireOverdueReservations(),
            ]);

            expect(expiredCount).toBe(isConfirmed ? 0 : 1);
            const expectedStatus = isConfirmed ? "CONFIRMED" : "CANCELLED";
            const stored = await readReservation(id);
            expect(stored.status).toBe(expectedStatus);
            expect(stored.rooms.map(({ status }) => status)).toEqual([
                expectedStatus,
                expectedStatus,
            ]);
        }
    });
});
