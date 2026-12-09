import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../src/app/api/payments/create-intent/route.js";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { auth } from "../../src/modules/auth/auth.js";
import { stripeGateway } from "../../src/modules/payments/stripe-gateway.js";
import { reservationHoldService } from "../../src/services/reservation-hold-service.js";
import { reservationService } from "../../src/services/reservation-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../../src/utils/calendar-date.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import { buildPaymentIntentInput } from "../helpers/factories/index.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

vi.mock("../../src/modules/auth/auth.js", () => ({ auth: vi.fn() }));
vi.mock("../../src/modules/payments/stripe-gateway.js", async (original) => ({
    ...(await original()),
    stripeGateway: {
        createIntent: vi.fn(),
        retrieveIntent: vi.fn(),
        cancelIntent: vi.fn(),
    },
}));

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

function buildIntent(id, status = "requires_payment_method") {
    return { id, status, clientSecret: `segredo-${id}` };
}

async function requestIntent(input) {
    const response = await POST(
        new Request("http://localhost/api/payments/create-intent", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(input),
        }),
    );
    return { status: response.status, body: await response.json() };
}

describe("POST /api/payments/create-intent against MySQL", () => {
    let customer;
    let reservation;

    function listPayments() {
        return getPrisma().payment.findMany({
            where: { reservationId: reservation.id },
            orderBy: { createdAt: "asc" },
        });
    }

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        stripeGateway.createIntent
            .mockReset()
            .mockImplementation(async ({ paymentId }) =>
                buildIntent(`pi_${paymentId}`),
            );
        stripeGateway.retrieveIntent
            .mockReset()
            .mockImplementation(async (id) => buildIntent(id));
        stripeGateway.cancelIntent
            .mockReset()
            .mockImplementation(async (id) => buildIntent(id, "canceled"));

        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        const owner = await createManager();
        const { hotel, unit } = await createHotelWithUnit(owner);
        const roomType = await createRoomType(owner, hotel.id);
        const room = await createRoom(owner, unit.id, roomType.id);
        await getPrisma().hotel.update({
            where: { id: hotel.id },
            data: { status: "PUBLISHED" },
        });
        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        const hold = await reservationHoldService.createHold(customer, {
            roomIds: [room.id],
            checkIn: addDays(today, 30),
            checkOut: addDays(today, 32),
        });
        ({ reservation } = await reservationService.createReservation(
            customer,
            {
                holdId: hold.holdId,
                guests: [buildGuest({ roomId: room.id })],
            },
        ));
        auth.mockReset().mockResolvedValue({ user: { id: customer.id } });
    });

    it("stores the attempt with the server amount and keeps the reservation pending", async () => {
        const { status, body } = await requestIntent(
            buildPaymentIntentInput({
                reservationId: reservation.id,
                amount: "0.01",
            }),
        );

        expect(status).toBe(201);
        expect(body.data).toMatchObject({
            amount: reservation.totals.totalAmount,
            status: "PENDING",
            clientSecret: `segredo-pi_${body.data.id}`,
        });
        const [payment] = await listPayments();
        expect(payment.amount.toFixed(2)).toBe(reservation.totals.totalAmount);
        expect(payment.stripePaymentIntentId).toBe(`pi_${payment.id}`);
        const stored = await getPrisma().reservation.findUnique({
            where: { id: reservation.id },
        });
        expect(stored.status).toBe("PENDING_PAYMENT");
        expect(stored.holdExpiresAt.toISOString()).toBe(
            reservation.holdExpiresAt,
        );
    });

    it("keeps a single payment when the same request runs in parallel", async () => {
        const input = buildPaymentIntentInput({
            reservationId: reservation.id,
        });

        const responses = await Promise.all([
            requestIntent(input),
            requestIntent(input),
        ]);

        expect(responses.map(({ status }) => status).sort()).toEqual([
            200, 201,
        ]);
        expect(await listPayments()).toHaveLength(1);
    });

    it("keeps the replaced attempt in the history", async () => {
        const input = buildPaymentIntentInput({
            reservationId: reservation.id,
        });
        await requestIntent(input);

        const { status } = await requestIntent({ ...input, method: "PIX" });

        expect(status).toBe(201);
        const payments = await listPayments();
        expect(
            payments.map((payment) => [payment.method, payment.status]).sort(),
        ).toEqual([
            ["CREDIT_CARD", "CANCELLED"],
            ["PIX", "PENDING"],
        ]);
    });

    it("answers 404 to another customer and 409 after the hold", async () => {
        const input = buildPaymentIntentInput({
            reservationId: reservation.id,
        });
        const other = await createUser({ role: USER_ROLES.CUSTOMER });
        auth.mockResolvedValue({ user: { id: other.id } });
        expect((await requestIntent(input)).status).toBe(404);

        auth.mockResolvedValue({ user: { id: customer.id } });
        await getPrisma().reservation.update({
            where: { id: reservation.id },
            data: { holdExpiresAt: new Date(Date.now() - 1000) },
        });
        const expired = await requestIntent(input);

        expect(expired.status).toBe(409);
        expect(expired.body.error.code).toBe("HOLD_EXPIRED");
        expect(await listPayments()).toEqual([]);
    });
});
