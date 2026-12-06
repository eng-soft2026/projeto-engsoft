import { beforeEach, describe, expect, it } from "vitest";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { availabilityRepository } from "../../src/repositories/availability-repository.js";
import { roomRepository } from "../../src/repositories/room-repository.js";
import { availabilityBlockService } from "../../src/services/availability-block-service.js";
import { calendarDateToDate } from "../../src/utils/calendar-date.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const MONEY_ZERO = "0.00";
const REASON = "Reforma";
let reservationSequence = 0;

function range(checkIn, checkOut) {
    return {
        checkIn: calendarDateToDate(checkIn),
        checkOut: calendarDateToDate(checkOut),
    };
}

async function createConfirmedReservation(userId, roomId, stay) {
    reservationSequence += 1;
    return getPrisma().reservation.create({
        data: {
            userId,
            code: `BLOCK-${reservationSequence}`,
            checkIn: stay.checkIn,
            checkOut: stay.checkOut,
            status: "CONFIRMED",
            subtotalAmount: MONEY_ZERO,
            discountAmount: MONEY_ZERO,
            grossAmount: MONEY_ZERO,
            serviceFee: MONEY_ZERO,
            platformCommission: MONEY_ZERO,
            totalAmount: MONEY_ZERO,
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
                    status: "CONFIRMED",
                },
            },
        },
    });
}

describe("availability blocks against MySQL", () => {
    let owner;
    let unit;
    let room;
    let otherRoom;

    function findUnavailable(checkIn, checkOut) {
        return availabilityRepository.findUnavailableRoomIds(
            { unitId: unit.id },
            range(checkIn, checkOut),
            { now: new Date() },
        );
    }

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createManager();
        const created = await createHotelWithUnit(owner);
        unit = created.unit;
        const roomType = await createRoomType(owner, created.hotel.id);
        room = await createRoom(owner, unit.id, roomType.id, { number: "101" });
        otherRoom = await createRoom(owner, unit.id, roomType.id, {
            number: "102",
        });
        await getPrisma().hotel.update({
            where: { id: created.hotel.id },
            data: { status: HOTEL_STATUSES.PUBLISHED },
        });
    });

    it("makes a blocked room unavailable only on its nights", async () => {
        await availabilityBlockService.createRoomBlock(owner, room.id, {
            startDate: "2027-03-10",
            endDate: "2027-03-12",
            reason: REASON,
        });

        expect(await findUnavailable("2027-03-11", "2027-03-13")).toEqual([
            room.id,
        ]);
        expect(await findUnavailable("2027-03-12", "2027-03-14")).toEqual([]);
        expect(await findUnavailable("2027-03-08", "2027-03-10")).toEqual([]);
        expect(await roomRepository.hasHistory(room.id)).toBe(true);
    });

    it("makes every room of a blocked unit unavailable", async () => {
        await availabilityBlockService.createUnitBlock(owner, unit.id, {
            startDate: "2027-03-10",
            endDate: "2027-03-12",
            reason: REASON,
        });

        expect(
            (await findUnavailable("2027-03-10", "2027-03-11")).sort(),
        ).toEqual([room.id, otherRoom.id].sort());
    });

    it("refuses a block over a confirmed reservation and warns about later ones", async () => {
        await createConfirmedReservation(
            owner.id,
            otherRoom.id,
            range("2027-03-11", "2027-03-13"),
        );
        await createConfirmedReservation(
            owner.id,
            room.id,
            range("2027-04-01", "2027-04-03"),
        );

        await expect(
            availabilityBlockService.createUnitBlock(owner, unit.id, {
                startDate: "2027-03-10",
                endDate: "2027-03-12",
                reason: REASON,
            }),
        ).rejects.toMatchObject({
            code: ERROR_CODES.BLOCK_CONFLICTS_WITH_RESERVATION,
        });

        const block = await availabilityBlockService.createRoomBlock(
            owner,
            room.id,
            {
                startDate: "2027-03-10",
                endDate: "2027-03-12",
                reason: REASON,
            },
        );
        expect(block.warnings).toEqual([
            expect.objectContaining({ code: "FUTURE_RESERVATIONS", count: 1 }),
        ]);
    });

    it("refuses overlapping blocks of the same room and accepts back-to-back ones", async () => {
        const input = {
            startDate: "2027-03-10",
            endDate: "2027-03-12",
            reason: REASON,
        };
        await availabilityBlockService.createRoomBlock(owner, room.id, input);

        await expect(
            availabilityBlockService.createRoomBlock(owner, room.id, {
                ...input,
                startDate: "2027-03-11",
                endDate: "2027-03-13",
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.BLOCK_OVERLAP });
        await expect(
            availabilityBlockService.createRoomBlock(owner, room.id, {
                ...input,
                startDate: "2027-03-12",
                endDate: "2027-03-13",
            }),
        ).resolves.toMatchObject({ startDate: "2027-03-12" });
    });

    it("deletes a future block and frees the room", async () => {
        const block = await availabilityBlockService.createRoomBlock(
            owner,
            room.id,
            {
                startDate: "2027-03-10",
                endDate: "2027-03-12",
                reason: REASON,
            },
        );

        await expect(
            availabilityBlockService.deleteBlock(owner, block.id),
        ).resolves.toEqual({ id: block.id, outcome: "DELETED" });
        expect(await findUnavailable("2027-03-10", "2027-03-12")).toEqual([]);
        await expect(
            availabilityBlockService.listRoomBlocks(owner, room.id),
        ).resolves.toMatchObject({ items: [], total: 0 });
    });
});
