import { beforeEach, describe, expect, it, vi } from "vitest";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { JOB_TYPES } from "../../src/modules/jobs/job-queues.js";
import { createStripeGateway } from "../../src/modules/payments/stripe-gateway.js";
import { createRefundService } from "../../src/services/refund-service.js";
import { reservationHoldService } from "../../src/services/reservation-hold-service.js";
import { reservationService } from "../../src/services/reservation-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../src/utils/calendar-date.js";
import { createRefundHandler } from "../../src/workers/handlers/refund-handler.js";
import { createJobHandlerRegistry } from "../../src/workers/job-handler-registry.js";
import { createJobProcessor } from "../../src/workers/job-processor.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import { FAKE_STRIPE_KEY } from "../helpers/stripe-webhook.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const INTENT_ID = "pi_integration_refund";
const QUEUE = JOB_TYPES.REFUND_PROCESS;

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

function toCents(amount) {
    return amount.times(100).toNumber();
}

function buildStripeError(type) {
    return Object.assign(new Error("Falha simulada do Stripe"), {
        type,
        code: null,
    });
}

function createFakeStripeClient() {
    const stored = [];
    const failures = [];
    const refunds = {
        list: vi.fn(async ({ payment_intent: intentId }) => ({
            object: "list",
            data: stored.filter((refund) => refund.payment_intent === intentId),
            has_more: false,
            url: "/v1/refunds",
        })),
        create: vi.fn(async (params, { idempotencyKey }) => {
            const failure = failures.shift();
            if (failure?.isBeforeStripe) {
                throw failure.error;
            }
            const existing = stored.find(
                (refund) => refund.idempotencyKey === idempotencyKey,
            );
            const refund = existing ?? {
                id: `re_test_${stored.length + 1}`,
                object: "refund",
                amount: params.amount,
                currency: "brl",
                payment_intent: params.payment_intent,
                metadata: params.metadata,
                reason: null,
                status: "succeeded",
                created: 1796817600,
                idempotencyKey,
            };
            if (!existing) {
                stored.push(refund);
            }
            if (failure) {
                throw failure.error;
            }
            return refund;
        }),
    };
    return {
        refunds,
        stored,
        failBeforeStripe(error) {
            failures.push({ error, isBeforeStripe: true });
        },
        failAfterStripe(error) {
            failures.push({ error, isBeforeStripe: false });
        },
    };
}

function createFakeChannel() {
    return {
        publish: vi.fn(() => true),
        waitForConfirms: vi.fn(async () => {}),
        ack: vi.fn(),
    };
}

function listPublishedQueues(channel) {
    return channel.publish.mock.calls.map(([, routingKey]) => routingKey);
}

describe("refund.process worker against MySQL", () => {
    let reservation;
    let reservationRooms;
    let payment;
    let stripe;
    let refundEvents;
    let refundService;
    let processor;
    let channel;

    function requestRefunds(rooms) {
        return refundService.requestRoomRefunds(
            reservation.id,
            rooms.map((room) => ({
                reservationRoomId: room.id,
                createdAt: room.createdAt,
                amount: room.totalPrice.toFixed(2),
            })),
        );
    }

    function deliver(refundId, attempt = 1) {
        const envelope = {
            jobId: refundId,
            type: QUEUE,
            payload: { refundId },
            attempt,
            correlationId: "req-refund-integration",
            createdAt: new Date().toISOString(),
        };
        return processor.process(channel, QUEUE, {
            content: Buffer.from(JSON.stringify(envelope)),
            fields: { redelivered: false },
        });
    }

    function readRefund(refundId) {
        return getPrisma().refund.findUnique({ where: { id: refundId } });
    }

    function readJob(refundId) {
        return getPrisma().jobExecution.findUnique({ where: { id: refundId } });
    }

    beforeEach(async () => {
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
        reservationRooms = await getPrisma().reservationRoom.findMany({
            where: { reservationId: reservation.id },
            orderBy: { createdAt: "asc" },
        });
        payment = await getPrisma().payment.create({
            data: {
                reservationId: reservation.id,
                method: "CREDIT_CARD",
                status: "PAID",
                amount: reservation.totals.totalAmount,
                stripePaymentIntentId: INTENT_ID,
            },
        });

        stripe = createFakeStripeClient();
        const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
        refundEvents = { publish: vi.fn(async () => {}) };
        refundService = createRefundService({
            stripeGateway: createStripeGateway({
                getConfig: () => ({ secretKey: FAKE_STRIPE_KEY }),
                createClient: () => ({ refunds: stripe.refunds }),
                logger,
            }),
            jobPublisher: { publish: vi.fn(async () => {}) },
            refundEvents,
            logger,
        });
        processor = createJobProcessor({
            registry: createJobHandlerRegistry([
                createRefundHandler({ refundService }),
            ]),
            logger,
        });
        channel = createFakeChannel();
    });

    it("refunds one room of the payment at Stripe and completes it (partial refund)", async () => {
        const [room] = reservationRooms;
        const [refundId] = await requestRefunds([room]);

        await deliver(refundId);

        expect(stripe.refunds.create).toHaveBeenCalledWith(
            {
                payment_intent: INTENT_ID,
                amount: toCents(room.totalPrice),
                metadata: { refundId },
            },
            { idempotencyKey: `refund-${refundId}` },
        );
        const refund = await readRefund(refundId);
        expect(refund).toMatchObject({
            paymentId: payment.id,
            reservationRoomId: room.id,
            status: "COMPLETED",
            stripeRefundId: "re_test_1",
        });
        expect(refund.amount.toFixed(2)).toBe(room.totalPrice.toFixed(2));
        expect(await readJob(refundId)).toMatchObject({
            type: QUEUE,
            status: "COMPLETED",
            attempts: 1,
        });
        expect(refundEvents.publish).toHaveBeenCalledTimes(1);
        expect(refundEvents.publish.mock.calls[0][0]).toMatchObject({
            type: "REFUND_UPDATED",
            status: "COMPLETED",
        });
    });

    it("refunds every room up to the paid amount and never more (total refund)", async () => {
        const refundIds = await requestRefunds(reservationRooms);

        for (const refundId of refundIds) {
            await deliver(refundId);
        }

        const refunds = await getPrisma().refund.findMany({
            where: { paymentId: payment.id },
        });
        expect(refunds).toHaveLength(2);
        expect(refunds.every(({ status }) => status === "COMPLETED")).toBe(
            true,
        );
        const refundedCents = stripe.stored.reduce(
            (sum, { amount }) => sum + amount,
            0,
        );
        expect(refundedCents).toBe(toCents(payment.amount));
        await expect(requestRefunds(reservationRooms)).resolves.toEqual([]);
    });

    it("refunds once at Stripe when the same job is delivered again", async () => {
        const [refundId] = await requestRefunds([reservationRooms[0]]);

        await deliver(refundId);
        await deliver(refundId);
        await refundService.processRefund(refundId);

        expect(stripe.refunds.create).toHaveBeenCalledTimes(1);
        expect(stripe.stored).toHaveLength(1);
        expect(refundEvents.publish).toHaveBeenCalledTimes(1);
    });

    it("reuses the Stripe refund when the answer was lost and the job is retried", async () => {
        const [refundId] = await requestRefunds([reservationRooms[0]]);
        stripe.failAfterStripe(buildStripeError("StripeConnectionError"));

        await deliver(refundId, 1);

        expect(await readRefund(refundId)).toMatchObject({
            status: "PROCESSING",
            stripeRefundId: null,
        });
        expect(await readJob(refundId)).toMatchObject({
            status: "RETRY_SCHEDULED",
            attempts: 1,
        });
        expect(listPublishedQueues(channel)).toEqual([`${QUEUE}.retry`]);

        await deliver(refundId, 2);

        expect(stripe.stored).toHaveLength(1);
        expect(await readRefund(refundId)).toMatchObject({
            status: "COMPLETED",
            stripeRefundId: stripe.stored[0].id,
        });
        expect(await readJob(refundId)).toMatchObject({
            status: "COMPLETED",
            attempts: 2,
        });
    });

    it("retries a Stripe outage and dead-letters it as a failed refund on the last attempt", async () => {
        const [refundId] = await requestRefunds([reservationRooms[0]]);
        for (let attempt = 1; attempt <= 3; attempt += 1) {
            stripe.failBeforeStripe(buildStripeError("StripeConnectionError"));
        }

        await deliver(refundId, 1);
        await deliver(refundId, 2);

        expect(await readRefund(refundId)).toMatchObject({
            status: "PROCESSING",
        });
        expect(await readJob(refundId)).toMatchObject({
            status: "RETRY_SCHEDULED",
            attempts: 2,
        });

        await deliver(refundId, 3);

        expect(await readRefund(refundId)).toMatchObject({
            status: "FAILED",
            stripeRefundId: null,
        });
        const job = await readJob(refundId);
        expect(job).toMatchObject({ status: "DEAD_LETTERED", attempts: 3 });
        expect(job.lastError).toContain("ServiceUnavailableError");
        expect(listPublishedQueues(channel)).toEqual([
            `${QUEUE}.retry`,
            `${QUEUE}.retry`,
            `${QUEUE}.dlq`,
        ]);
        expect(stripe.stored).toEqual([]);
        expect(refundEvents.publish).toHaveBeenCalledTimes(1);
        expect(refundEvents.publish.mock.calls[0][0]).toMatchObject({
            type: "REFUND_UPDATED",
            status: "FAILED",
        });
    });

    it("dead-letters at once a refund Stripe refuses", async () => {
        const [refundId] = await requestRefunds([reservationRooms[0]]);
        stripe.failBeforeStripe(buildStripeError("StripeInvalidRequestError"));

        await deliver(refundId, 1);

        expect((await readRefund(refundId)).status).toBe("FAILED");
        expect(await readJob(refundId)).toMatchObject({
            status: "DEAD_LETTERED",
            attempts: 1,
        });
        expect(listPublishedQueues(channel)).toEqual([`${QUEUE}.dlq`]);
    });
});
