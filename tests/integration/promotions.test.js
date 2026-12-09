import { beforeEach, describe, expect, it } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { createPromotionSchema } from "../../src/schemas/promotion-schemas.js";
import { homeService } from "../../src/services/home-service.js";
import { hotelManagerService } from "../../src/services/hotel-manager-service.js";
import { promotionService } from "../../src/services/promotion-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../src/utils/calendar-date.js";
import { buildPromotionInput } from "../helpers/factories/index.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const CONTEXT = Object.freeze({ requestId: "req-promotion" });

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

describe("promotions against MySQL", () => {
    let owner;
    let stranger;
    let hotel;
    let targets;
    let input;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createManager();
        stranger = await createManager();
        const created = await createHotelWithUnit(owner);
        hotel = created.hotel;
        const roomType = await createRoomType(owner, hotel.id);
        const room = await createRoom(owner, created.unit.id, roomType.id);
        targets = [
            { type: "HOTEL", id: hotel.id },
            { type: "UNIT", id: created.unit.id },
            { type: "ROOM_TYPE", id: roomType.id },
            { type: "ROOM", id: room.id },
        ];
        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        input = createPromotionSchema.parse(
            buildPromotionInput({
                validFrom: today,
                validUntil: addDays(today, 30),
                stayFrom: addDays(today, 10),
                stayUntil: addDays(today, 60),
                minimumSubtotalAmount: "300",
                targets,
            }),
        );
    });

    it("creates, edits, deactivates and activates, auditing each step", async () => {
        const created = await promotionService.createPromotion(
            owner,
            input,
            CONTEXT,
        );
        expect(created).toMatchObject({
            hotelId: hotel.id,
            discountValue: "10.00",
            minimumSubtotalAmount: "300.00",
            validFrom: input.validFrom,
            status: "ACTIVE",
        });
        expect(created.targets.map(({ type, id }) => ({ type, id }))).toEqual(
            targets,
        );

        const updated = await promotionService.updatePromotion(
            owner,
            created.id,
            {
                discountType: "FIXED_AMOUNT",
                discountValue: "25.00",
                targets: [targets[3]],
            },
            CONTEXT,
        );
        expect(updated).toMatchObject({
            discountType: "FIXED_AMOUNT",
            discountValue: "25.00",
            targets: [targets[3]],
        });
        expect(await getPrisma().promotionHotel.count()).toBe(0);

        const inactive = await promotionService.deactivatePromotion(
            owner,
            created.id,
            CONTEXT,
        );
        expect(inactive.status).toBe("INACTIVE");
        await promotionService.deactivatePromotion(owner, created.id, CONTEXT);
        const active = await promotionService.activatePromotion(
            owner,
            created.id,
            CONTEXT,
        );
        expect(active.status).toBe("ACTIVE");

        const logs = await getPrisma().auditLog.findMany({
            where: { entityType: "PROMOTION", entityId: created.id },
        });
        expect(logs.map(({ action }) => action).sort()).toEqual([
            "CREATE",
            "DEACTIVATE",
            "REACTIVATE",
            "UPDATE",
        ]);
        for (const log of logs) {
            expect(log).toMatchObject({
                userId: owner.id,
                reason: null,
                requestId: "req-promotion",
            });
        }
    });

    it("shows and changes the promotion only for who manages the hotel", async () => {
        const { id } = await promotionService.createPromotion(
            owner,
            input,
            CONTEXT,
        );

        expect(await promotionService.listPromotions(stranger)).toMatchObject({
            items: [],
            total: 0,
        });
        await expect(
            promotionService.deactivatePromotion(stranger, id, CONTEXT),
        ).rejects.toMatchObject({ code: "PROMOTION_NOT_FOUND" });

        await hotelManagerService.addManager(owner, hotel.id, {
            email: stranger.email,
        });

        expect(
            await promotionService.listPromotions(stranger, {
                hotelId: hotel.id,
            }),
        ).toMatchObject({ items: [{ id }], total: 1 });
        await expect(
            promotionService.deactivatePromotion(stranger, id, CONTEXT),
        ).resolves.toMatchObject({ isActive: false });
    });

    it("stores nothing when a target belongs to another manager", async () => {
        await expect(
            promotionService.createPromotion(stranger, input, CONTEXT),
        ).rejects.toMatchObject({ code: "HOTEL_NOT_FOUND" });

        expect(await getPrisma().promotion.count()).toBe(0);
        expect(
            await getPrisma().auditLog.count({
                where: { entityType: "PROMOTION" },
            }),
        ).toBe(0);
    });

    it("lists open offers of published hotels on the home and drops expired ones", async () => {
        const { id } = await promotionService.createPromotion(
            owner,
            input,
            CONTEXT,
        );
        const prisma = getPrisma();

        expect((await homeService.getHome()).offers).toEqual([]);

        await prisma.hotel.update({
            where: { id: hotel.id },
            data: { status: "PUBLISHED" },
        });
        expect((await homeService.getHome()).offers).toMatchObject([
            {
                id,
                discountValue: "10.00",
                validUntil: input.validUntil,
                hotel: { id: hotel.id, coverImage: null },
            },
        ]);

        await prisma.promotion.update({
            where: { id },
            data: { usageLimit: 1, usageCount: 1 },
        });
        expect((await homeService.getHome()).offers).toEqual([]);

        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        await prisma.promotion.update({
            where: { id },
            data: {
                usageLimit: null,
                validFrom: calendarDateToDate(addDays(today, -10)),
                validUntil: calendarDateToDate(addDays(today, -1)),
            },
        });
        expect((await homeService.getHome()).offers).toEqual([]);
    });
});
