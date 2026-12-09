import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../src/app/api/payments/webhook/route.js";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { stripeGateway } from "../../src/modules/payments/stripe-gateway.js";
import { reservationExpirationService } from "../../src/services/reservation-expiration-service.js";
import { reservationHoldService } from "../../src/services/reservation-hold-service.js";
import { reservationService } from "../../src/services/reservation-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../src/utils/calendar-date.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import {
    buildStripeEvent,
    FAKE_STRIPE_KEY,
    FAKE_WEBHOOK_SECRET,
    signStripeEvent,
} from "../helpers/stripe-webhook.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

vi.mock("../../src/modules/payments/stripe-gateway.js", async (original) => {
    const actual = await original();
    return {
        ...actual,
        stripeGateway: { ...actual.stripeGateway, cancelIntent: vi.fn() },
    };
});

const FAILED = "payment_intent.payment_failed";

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

async function sendEvent({ id, type, intentId = "pi_1" }, secret) {
    const { rawBody, signature } = signStripeEvent(
        buildStripeEvent({ id, type, intent: { id: intentId } }),
        secret,
    );
    const response = await POST(
        new Request("http://localhost/api/payments/webhook", {
            method: "POST",
            headers: { "stripe-signature": signature },
            body: rawBody,
        }),
    );
    return response.status;
}

describe("POST /api/payments/webhook against MySQL", () => {
    let reservation;

    function createPayment(stripePaymentIntentId) {
        return getPrisma().payment.create({
            data: {
                reservationId: reservation.id,
                method: "CREDIT_CARD",
                amount: reservation.totals.totalAmount,
                stripePaymentIntentId,
            },
        });
    }

    function readStored() {
        return getPrisma().reservation.findUnique({
            where: { id: reservation.id },
            include: {
                rooms: true,
                payments: {
                    include: { refunds: true },
                    orderBy: { stripePaymentIntentId: "asc" },
                },
            },
        });
    }

    function expireDeadline() {
        return getPrisma().reservation.update({
            where: { id: reservation.id },
            data: { holdExpiresAt: new Date(Date.now() - 1000) },
        });
    }

    beforeEach(async () => {
        vi.stubEnv("STRIPE_SECRET_KEY", FAKE_STRIPE_KEY);
        vi.stubEnv("STRIPE_WEBHOOK_SECRET", FAKE_WEBHOOK_SECRET);
        stripeGateway.cancelIntent
            .mockReset()
            .mockResolvedValue({ status: "canceled" });
        await resetDatabase();
        await seedBaseData();
        await flushRedis();

        const customer = await createUser({ role: USER_ROLES.CUSTOMER });
        const owner = await createManager();
        const { hotel, unit } = await createHotelWithUnit(owner);
        const roomType = await createRoomType(owner, hotel.id);
        const rooms = [
            await createRoom(owner, unit.id, roomType.id, { number: "101" }),
            await createRoom(owner, unit.id, roomType.id, { number: "102" }),
        ];
        await getPrisma().hotel.update({
            where: { id: hotel.id },
            data: { status: "PUBLISHED" },
        });
        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        const roomIds = rooms.map(({ id }) => id);
        const hold = await reservationHoldService.createHold(customer, {
            roomIds,
            checkIn: addDays(today, 30),
            checkOut: addDays(today, 32),
        });
        ({ reservation } = await reservationService.createReservation(
            customer,
            {
                holdId: hold.holdId,
                guests: roomIds.map((roomId) => buildGuest({ roomId })),
            },
        ));
        await createPayment("pi_1");
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("confirms once when the same event arrives several times at once", async () => {
        const statuses = await Promise.all([
            sendEvent({ id: "evt_1" }),
            sendEvent({ id: "evt_1" }),
            sendEvent({ id: "evt_1" }),
        ]);
        statuses.push(await sendEvent({ id: "evt_1" }));

        expect(statuses).toEqual([200, 200, 200, 200]);
        const stored = await readStored();
        expect(stored.status).toBe("CONFIRMED");
        expect(stored.rooms.map(({ status }) => status)).toEqual([
            "CONFIRMED",
            "CONFIRMED",
        ]);
        expect(stored.payments).toMatchObject([
            { status: "PAID", refunds: [] },
        ]);
        const events = await getPrisma().stripeWebhookEvent.findMany();
        expect(events).toMatchObject([
            { stripeEventId: "evt_1", status: "PROCESSED" },
        ]);
        expect(JSON.stringify(events)).not.toContain("segredo-do-cliente");
    });

    it("refuses an invalid signature without any effect", async () => {
        expect(await sendEvent({ id: "evt_1" }, "whsec_other")).toBe(400);

        const stored = await readStored();
        expect(stored.status).toBe("PENDING_PAYMENT");
        expect(stored.payments[0].status).toBe("PENDING");
        expect(await getPrisma().stripeWebhookEvent.count()).toBe(0);
    });

    it("requests the refund of every room when paid after the deadline", async () => {
        await expireDeadline();

        expect(await sendEvent({ id: "evt_1" })).toBe(200);
        expect(await sendEvent({ id: "evt_1" })).toBe(200);

        const stored = await readStored();
        expect(stored.status).toBe("PENDING_PAYMENT");
        const [payment] = stored.payments;
        expect(payment.status).toBe("PAID");
        expect(payment.refunds).toHaveLength(2);
        const refunded = payment.refunds.reduce(
            (total, { amount }) => amount.plus(total),
            0,
        );
        expect(refunded.toFixed(2)).toBe(reservation.totals.totalAmount);
        expect(payment.refunds.map(({ status }) => status)).toEqual([
            "REQUESTED",
            "REQUESTED",
        ]);
    });

    it("cancels the payment of an expired reservation and refunds a late approval", async () => {
        await expireDeadline();

        await reservationExpirationService.expireOverdueReservations();

        expect(stripeGateway.cancelIntent).toHaveBeenCalledWith("pi_1");
        const expired = await readStored();
        expect(expired.status).toBe("CANCELLED");
        expect(expired.payments[0].status).toBe("CANCELLED");

        expect(await sendEvent({ id: "evt_1" })).toBe(200);

        const late = await readStored();
        expect(late.status).toBe("CANCELLED");
        expect(late.payments[0].status).toBe("PAID");
        expect(late.payments[0].refunds).toHaveLength(2);
    });

    it("keeps the deadline after a refusal and accepts a late approval", async () => {
        expect(await sendEvent({ id: "evt_1", type: FAILED })).toBe(200);

        const refused = await readStored();
        expect(refused.status).toBe("PENDING_PAYMENT");
        expect(refused.holdExpiresAt.toISOString()).toBe(
            reservation.holdExpiresAt,
        );
        expect(refused.payments[0].status).toBe("FAILED");
        expect(stripeGateway.cancelIntent).toHaveBeenCalledWith("pi_1");

        expect(await sendEvent({ id: "evt_2" })).toBe(200);
        expect(await sendEvent({ id: "evt_3", type: FAILED })).toBe(200);

        const approved = await readStored();
        expect(approved.status).toBe("CONFIRMED");
        expect(approved.payments[0].status).toBe("PAID");
    });

    it("confirms with one of two simultaneous payments and refunds the other", async () => {
        await createPayment("pi_2");

        const statuses = await Promise.all([
            sendEvent({ id: "evt_1", intentId: "pi_1" }),
            sendEvent({ id: "evt_2", intentId: "pi_2" }),
        ]);

        expect(statuses).toEqual([200, 200]);
        const stored = await readStored();
        expect(stored.status).toBe("CONFIRMED");
        expect(stored.payments.map(({ status }) => status)).toEqual([
            "PAID",
            "PAID",
        ]);
        expect(
            stored.payments.map(({ refunds }) => refunds.length).sort(),
        ).toEqual([0, 2]);
    });
});
