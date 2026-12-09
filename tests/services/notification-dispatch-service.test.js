import { describe, expect, it, vi } from "vitest";
import { PermanentJobError } from "../../src/modules/jobs/permanent-job-error.js";
import { createNotificationDispatchService } from "../../src/services/notification-dispatch-service.js";
import { createDeterministicUuid } from "../../src/utils/deterministic-uuid.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const HOTEL_ID = "22222222-2222-4222-8222-222222222222";
const OWNER_ID = "33333333-3333-4333-8333-333333333333";
const CO_MANAGER_ID = "44444444-4444-4444-8444-444444444444";
const ADMIN_ID = "55555555-5555-4555-8555-555555555555";
const OTHER_ADMIN_ID = "66666666-6666-4666-8666-666666666666";
const OCCURRED_AT = "2026-12-09T12:00:00.000Z";

const HOTEL = Object.freeze({
    id: HOTEL_ID,
    name: "Hotel Mar",
    ownerUserId: OWNER_ID,
    managers: [{ userId: CO_MANAGER_ID }],
});

function buildEvent(type, overrides = {}) {
    return {
        type,
        hotelId: HOTEL_ID,
        actorUserId: ADMIN_ID,
        fromStatus: "PUBLISHED",
        toStatus: "BLOCKED",
        reason: "Documentos vencidos",
        occurredAt: OCCURRED_AT,
        ...overrides,
    };
}

function createWorld({ hotel = HOTEL, activeIds } = {}) {
    const hotelRepository = { findById: vi.fn(async () => hotel) };
    const userRepository = {
        listActiveIds: vi.fn(async ({ ids, role }) => {
            const found = role ? [ADMIN_ID, OTHER_ADMIN_ID] : ids;
            return (activeIds ?? found)
                .filter((id) => found.includes(id))
                .map((id) => ({ id }));
        }),
    };
    const notificationRepository = {
        createManyIfAbsent: vi.fn(async (items) => items.length),
    };
    const emailQueue = { enqueue: vi.fn(async () => {}) };
    const service = createNotificationDispatchService({
        hotelRepository,
        userRepository,
        notificationRepository,
        emailQueue,
    });
    return {
        service,
        hotelRepository,
        userRepository,
        notificationRepository,
        emailQueue,
    };
}

function readNotifications(notificationRepository) {
    return notificationRepository.createManyIfAbsent.mock.calls[0][0];
}

describe("createNotificationDispatchService (RF098, doc 13)", () => {
    it("notifies every active administrator when a hotel is submitted for review", async () => {
        const world = createWorld();

        const result = await world.service.dispatchHotelEvent(
            buildEvent("HOTEL_SUBMITTED", {
                actorUserId: OWNER_ID,
                fromStatus: "DRAFT",
                toStatus: "UNDER_REVIEW",
                reason: null,
            }),
            { jobId: JOB_ID },
        );

        expect(result).toEqual({ recipientCount: 2 });
        expect(world.userRepository.listActiveIds).toHaveBeenCalledWith({
            role: "ADMIN",
        });
        const notifications = readNotifications(world.notificationRepository);
        expect(notifications.map(({ userId }) => userId)).toEqual([
            ADMIN_ID,
            OTHER_ADMIN_ID,
        ]);
        expect(notifications[0]).toMatchObject({
            type: "HOTEL_SUBMITTED",
            title: "Novo hotel para análise",
            message: "O hotel Hotel Mar foi enviado para análise.",
            metadata: { hotelId: HOTEL_ID, reason: null },
        });
        expect(world.emailQueue.enqueue).toHaveBeenCalledWith(
            {
                userId: ADMIN_ID,
                template: "ADMIN_ALERT",
                data: {
                    title: "Novo hotel para análise",
                    message: "O hotel Hotel Mar foi enviado para análise.",
                    details: [{ label: "Hotel", value: "Hotel Mar" }],
                    path: `/admin/hotels/${HOTEL_ID}`,
                },
                notificationId: notifications[0].id,
            },
            { jobId: createDeterministicUuid(JOB_ID, ADMIN_ID, "email") },
        );
    });

    it.each([
        ["HOTEL_APPROVED", "HOTEL_APPROVED", {}, "Hotel aprovado"],
        [
            "HOTEL_CHANGES_REQUESTED",
            "HOTEL_CHANGES_REQUESTED",
            { reason: "Documentos vencidos" },
            "Correções solicitadas",
        ],
        [
            "HOTEL_BLOCKED",
            "HOTEL_BLOCKED",
            { reason: "Documentos vencidos" },
            "Hotel bloqueado",
        ],
        [
            "HOTEL_UNBLOCKED",
            "HOTEL_UNBLOCKED",
            { status: "PUBLISHED", reason: "Documentos vencidos" },
            "Hotel desbloqueado",
        ],
    ])(
        "notifies the owner and the additional managers on %s",
        async (type, template, extraData, title) => {
            const world = createWorld();
            const toStatus =
                type === "HOTEL_UNBLOCKED" ? "PUBLISHED" : "BLOCKED";

            await world.service.dispatchHotelEvent(
                buildEvent(type, { toStatus }),
                { jobId: JOB_ID },
            );

            expect(world.userRepository.listActiveIds).toHaveBeenCalledWith({
                ids: [OWNER_ID, CO_MANAGER_ID],
            });
            const notifications = readNotifications(
                world.notificationRepository,
            );
            expect(notifications).toHaveLength(2);
            for (const notification of notifications) {
                expect(notification).toMatchObject({ type, title });
            }
            expect(world.emailQueue.enqueue).toHaveBeenCalledTimes(2);
            expect(world.emailQueue.enqueue).toHaveBeenCalledWith(
                {
                    userId: OWNER_ID,
                    template,
                    data: {
                        hotelId: HOTEL_ID,
                        hotelName: "Hotel Mar",
                        ...extraData,
                    },
                    notificationId: createDeterministicUuid(
                        JOB_ID,
                        OWNER_ID,
                        "notification",
                    ),
                },
                { jobId: createDeterministicUuid(JOB_ID, OWNER_ID, "email") },
            );
        },
    );

    it("skips inactive managers and does not repeat the owner", async () => {
        const world = createWorld({
            hotel: { ...HOTEL, managers: [{ userId: OWNER_ID }] },
            activeIds: [],
        });

        const result = await world.service.dispatchHotelEvent(
            buildEvent("HOTEL_APPROVED"),
            { jobId: JOB_ID },
        );

        expect(world.userRepository.listActiveIds).toHaveBeenCalledWith({
            ids: [OWNER_ID],
        });
        expect(result).toEqual({ recipientCount: 0 });
        expect(
            world.notificationRepository.createManyIfAbsent,
        ).not.toHaveBeenCalled();
        expect(world.emailQueue.enqueue).not.toHaveBeenCalled();
    });

    it("uses the same notification and e-mail ids when the job runs again", async () => {
        const first = createWorld();
        const second = createWorld();
        const event = buildEvent("HOTEL_BLOCKED");

        await first.service.dispatchHotelEvent(event, { jobId: JOB_ID });
        await second.service.dispatchHotelEvent(event, { jobId: JOB_ID });

        expect(readNotifications(second.notificationRepository)).toEqual(
            readNotifications(first.notificationRepository),
        );
        expect(second.emailQueue.enqueue.mock.calls).toEqual(
            first.emailQueue.enqueue.mock.calls,
        );
    });

    it("creates the notifications before enqueuing the e-mails", async () => {
        const world = createWorld();
        world.emailQueue.enqueue.mockRejectedValueOnce(
            new Error("broker down"),
        );

        await expect(
            world.service.dispatchHotelEvent(buildEvent("HOTEL_BLOCKED"), {
                jobId: JOB_ID,
            }),
        ).rejects.toThrow("broker down");
        expect(
            world.notificationRepository.createManyIfAbsent,
        ).toHaveBeenCalledTimes(1);
    });

    it("fails permanently when the hotel no longer exists", async () => {
        const world = createWorld({ hotel: null });

        await expect(
            world.service.dispatchHotelEvent(buildEvent("HOTEL_BLOCKED"), {
                jobId: JOB_ID,
            }),
        ).rejects.toBeInstanceOf(PermanentJobError);
        expect(world.emailQueue.enqueue).not.toHaveBeenCalled();
    });

    it("fails permanently on an unknown event type", async () => {
        const world = createWorld();

        await expect(
            world.service.dispatchHotelEvent(buildEvent("HOTEL_ARCHIVED"), {
                jobId: JOB_ID,
            }),
        ).rejects.toBeInstanceOf(PermanentJobError);
        expect(world.hotelRepository.findById).not.toHaveBeenCalled();
    });
});
