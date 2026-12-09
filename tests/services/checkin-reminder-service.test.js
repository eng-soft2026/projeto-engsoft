import { describe, expect, it, vi } from "vitest";
import { buildCheckInReminderIds } from "../../src/modules/reservations/checkin-reminder-rules.js";
import {
    createCheckInReminderService,
    MISSING_ADDRESS_TEXT,
} from "../../src/services/checkin-reminder-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const NOW = "2026-12-09T12:00:00.000Z";
const RESERVATION_ID = "0b6f3f4e-2c1a-4d5e-8f70-9a1b2c3d4e5f";
const USER_ID = "7c1e2d3f-4a5b-4c6d-8e7f-0a1b2c3d4e5f";

const ADDRESS = {
    street: "Rua das Flores",
    number: "10",
    complement: null,
    neighborhood: "Centro",
    city: "Ubatuba",
    state: "SP",
};

function buildReservation(overrides = {}) {
    const { checkIn = "2026-12-11", address = ADDRESS, ...rest } = overrides;
    return {
        id: RESERVATION_ID,
        userId: USER_ID,
        code: "ABCD2345",
        checkIn: new Date(`${checkIn}T00:00:00.000Z`),
        checkOut: new Date("2026-12-13T00:00:00.000Z"),
        totalAmount: "980.5",
        rooms: [
            {
                room: {
                    unit: {
                        checkInTime: new Date("1970-01-01T09:00:00.000Z"),
                        hotel: { name: "Hotel Mar" },
                        address,
                    },
                },
            },
        ],
        ...rest,
    };
}

function buildContext(reservations, { sentIds = [] } = {}) {
    const notified = new Set(sentIds);
    const reservationRepository = {
        listForCheckInReminder: vi.fn(async () => reservations),
    };
    const notificationRepository = {
        listExistingIds: vi.fn(async (ids) =>
            ids.filter((id) => notified.has(id)),
        ),
        createManyIfAbsent: vi.fn(async (items) => {
            items.forEach(({ id }) => notified.add(id));
            return items.length;
        }),
    };
    const emailQueue = { enqueue: vi.fn(async () => {}) };
    const logger = { info: vi.fn(), error: vi.fn() };
    const service = createCheckInReminderService({
        reservationRepository,
        notificationRepository,
        emailQueue,
        clock: createFakeClock(NOW).now,
        logger,
    });
    return {
        service,
        reservationRepository,
        notificationRepository,
        emailQueue,
        logger,
    };
}

describe("createCheckInReminderService", () => {
    it("sends one in-app notification and one e-mail 48 h before check-in", async () => {
        const context = buildContext([buildReservation()]);
        const { notificationId, emailJobId } =
            buildCheckInReminderIds(RESERVATION_ID);

        await expect(context.service.sendDueReminders()).resolves.toEqual({
            sentCount: 1,
        });

        expect(
            context.reservationRepository.listForCheckInReminder,
        ).toHaveBeenCalledWith({
            from: new Date("2026-12-09T00:00:00.000Z"),
            to: new Date("2026-12-11T00:00:00.000Z"),
        });
        expect(
            context.notificationRepository.createManyIfAbsent,
        ).toHaveBeenCalledWith([
            {
                id: notificationId,
                userId: USER_ID,
                type: "CHECKIN_REMINDER",
                title: "Seu check-in está chegando",
                message:
                    "Sua hospedagem no Hotel Mar começa em 11/12/2026, com check-in a partir de 09:00.",
                metadata: {
                    reservationId: RESERVATION_ID,
                    reservationCode: "ABCD2345",
                    checkIn: "2026-12-11",
                },
            },
        ]);
        expect(context.emailQueue.enqueue).toHaveBeenCalledWith(
            {
                userId: USER_ID,
                template: "CHECKIN_REMINDER",
                data: {
                    reservation: {
                        id: RESERVATION_ID,
                        code: "ABCD2345",
                        hotelName: "Hotel Mar",
                        checkIn: "2026-12-11",
                        checkOut: "2026-12-13",
                        totalPrice: "980.50",
                    },
                    checkInTime: "09:00",
                    address: "Rua das Flores, 10 - Centro, Ubatuba/SP",
                },
                notificationId,
            },
            { jobId: emailJobId },
        );
    });

    it("waits until the check-in is within 48 h", async () => {
        const context = buildContext([
            buildReservation({ checkIn: "2026-12-11", rooms: [] }),
            buildReservation({
                id: "c3d4e5f6-0000-4000-8000-000000000001",
                checkIn: "2026-12-11",
                rooms: [
                    {
                        room: {
                            unit: {
                                checkInTime: new Date(
                                    "1970-01-01T15:00:00.000Z",
                                ),
                                hotel: { name: "Hotel Mar" },
                                address: ADDRESS,
                            },
                        },
                    },
                ],
            }),
        ]);

        await expect(context.service.hasPendingReminders()).resolves.toBe(
            false,
        );
        await expect(context.service.sendDueReminders()).resolves.toEqual({
            sentCount: 0,
        });
        expect(context.emailQueue.enqueue).not.toHaveBeenCalled();
        expect(
            context.notificationRepository.listExistingIds,
        ).not.toHaveBeenCalled();
    });

    it("never sends a second reminder for the same reservation", async () => {
        const context = buildContext([buildReservation()]);

        await context.service.sendDueReminders();
        await expect(context.service.hasPendingReminders()).resolves.toBe(
            false,
        );
        await expect(context.service.sendDueReminders()).resolves.toEqual({
            sentCount: 0,
        });

        expect(
            context.notificationRepository.createManyIfAbsent,
        ).toHaveBeenCalledTimes(1);
        expect(context.emailQueue.enqueue).toHaveBeenCalledTimes(1);
    });

    it("skips a reservation without confirmed rooms", async () => {
        const context = buildContext([buildReservation({ rooms: [] })]);

        await expect(context.service.sendDueReminders()).resolves.toEqual({
            sentCount: 0,
        });
        expect(context.emailQueue.enqueue).not.toHaveBeenCalled();
    });

    it("falls back to a generic text when the unit has no address", async () => {
        const context = buildContext([buildReservation({ address: null })]);

        await context.service.sendDueReminders();

        expect(context.emailQueue.enqueue.mock.calls[0][0].data.address).toBe(
            MISSING_ADDRESS_TEXT,
        );
    });

    it("reports pending reminders to the scheduler", async () => {
        const context = buildContext([buildReservation()]);

        await expect(context.service.hasPendingReminders()).resolves.toBe(true);
        expect(context.emailQueue.enqueue).not.toHaveBeenCalled();
    });

    it("keeps going after a failure and then fails the job for a retry", async () => {
        const second = buildReservation({
            id: "c3d4e5f6-0000-4000-8000-000000000002",
        });
        const context = buildContext([buildReservation(), second]);
        context.emailQueue.enqueue.mockRejectedValueOnce(
            new Error("RabbitMQ down"),
        );

        await expect(context.service.sendDueReminders()).rejects.toThrow(
            "1 of 2 check-in reminders could not be sent",
        );
        expect(context.emailQueue.enqueue).toHaveBeenCalledTimes(2);
        expect(context.logger.error).toHaveBeenCalledWith(
            "Check-in reminder not sent",
            expect.objectContaining({ reservationId: RESERVATION_ID }),
        );
    });
});
