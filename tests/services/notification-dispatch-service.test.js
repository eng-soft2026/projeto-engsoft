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

const RESERVATION_ID = "77777777-7777-4777-8777-777777777777";
const ROOM_ITEM_ID = "88888888-8888-4888-8888-888888888888";
const CUSTOMER_ID = "99999999-9999-4999-8999-999999999999";
const UNIT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const REVIEW_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REPLY_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const UNIT = Object.freeze({ id: UNIT_ID, name: "Centro", hotel: HOTEL });

const RESERVATION = Object.freeze({
    id: RESERVATION_ID,
    userId: CUSTOMER_ID,
    code: "RSV-ABC123",
    checkIn: new Date("2026-12-20T00:00:00.000Z"),
    checkOut: new Date("2026-12-22T00:00:00.000Z"),
    totalAmount: "880.00",
    holdExpiresAt: new Date("2026-12-09T12:15:00.000Z"),
    rooms: [{ id: ROOM_ITEM_ID, room: { unit: UNIT } }],
});

const RESERVATION_SUMMARY = Object.freeze({
    id: RESERVATION_ID,
    code: "RSV-ABC123",
    hotelName: "Hotel Mar",
    checkIn: "2026-12-20",
    checkOut: "2026-12-22",
    totalPrice: "880.00",
});

const REPLY = Object.freeze({
    id: REPLY_ID,
    content: "Obrigado pela visita!",
    reviewId: REVIEW_ID,
    reviewAuthorUserId: CUSTOMER_ID,
    reservationId: RESERVATION_ID,
    hotel: { id: HOTEL_ID, name: "Hotel Mar" },
});

function buildReservationEvent(type, overrides = {}) {
    return {
        type,
        reservationId: RESERVATION_ID,
        userId: CUSTOMER_ID,
        occurredAt: OCCURRED_AT,
        ...overrides,
    };
}

function findEmail(emailQueue, userId) {
    return emailQueue.enqueue.mock.calls.find(
        ([email]) => email.userId === userId,
    )?.[0];
}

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

function createWorld({
    hotel = HOTEL,
    activeIds,
    reservation = RESERVATION,
    reply = REPLY,
} = {}) {
    const hotelRepository = { findById: vi.fn(async () => hotel) };
    const reservationRepository = {
        findByIdWithHotel: vi.fn(async () => reservation),
    };
    const reviewReplyRepository = {
        findReplyForNotification: vi.fn(async () => reply),
    };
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
        reservationRepository,
        reviewReplyRepository,
        emailQueue,
    });
    return {
        service,
        hotelRepository,
        reservationRepository,
        reviewReplyRepository,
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

describe("createNotificationDispatchService reservation and review events (BE-87, doc 13)", () => {
    it("notifies the customer and the hotel managers of a new reservation", async () => {
        const world = createWorld();

        const result = await world.service.dispatchEvent(
            buildReservationEvent("RESERVATION_CREATED", {
                code: "RSV-ABC123",
            }),
            { jobId: JOB_ID },
        );

        expect(result).toEqual({ recipientCount: 3 });
        expect(
            world.reservationRepository.findByIdWithHotel,
        ).toHaveBeenCalledWith(RESERVATION_ID);
        const notifications = readNotifications(world.notificationRepository);
        expect(
            notifications.map(({ userId, type, title }) => ({
                userId,
                type,
                title,
            })),
        ).toEqual([
            {
                userId: CUSTOMER_ID,
                type: "RESERVATION_CREATED",
                title: "Reserva criada",
            },
            {
                userId: OWNER_ID,
                type: "RESERVATION_CREATED",
                title: "Nova reserva",
            },
            {
                userId: CO_MANAGER_ID,
                type: "RESERVATION_CREATED",
                title: "Nova reserva",
            },
        ]);
        expect(notifications[0].metadata).toMatchObject({
            reservationId: RESERVATION_ID,
            reservationCode: "RSV-ABC123",
        });
        expect(world.emailQueue.enqueue).toHaveBeenCalledWith(
            {
                userId: CUSTOMER_ID,
                template: "RESERVATION_CREATED",
                data: {
                    reservation: RESERVATION_SUMMARY,
                    holdExpiresAt: "2026-12-09T12:15:00.000Z",
                },
                notificationId: createDeterministicUuid(
                    JOB_ID,
                    CUSTOMER_ID,
                    "notification",
                ),
            },
            { jobId: createDeterministicUuid(JOB_ID, CUSTOMER_ID, "email") },
        );
        expect(findEmail(world.emailQueue, OWNER_ID)).toMatchObject({
            template: "MANAGER_ALERT",
            data: {
                title: "Nova reserva",
                message:
                    "Nova reserva RSV-ABC123 no Hotel Mar, de 20/12/2026 a 22/12/2026.",
                path: `/manager/reservations/${RESERVATION_ID}`,
            },
        });
    });

    it("notifies the customer in-app only when the reservation has no hold deadline", async () => {
        const world = createWorld({
            reservation: { ...RESERVATION, holdExpiresAt: null },
        });

        await world.service.dispatchEvent(
            buildReservationEvent("RESERVATION_CREATED", {
                code: "RSV-ABC123",
            }),
            { jobId: JOB_ID },
        );

        expect(readNotifications(world.notificationRepository)).toHaveLength(3);
        expect(findEmail(world.emailQueue, CUSTOMER_ID)).toBeUndefined();
        expect(world.emailQueue.enqueue).toHaveBeenCalledTimes(2);
    });

    it.each([
        [
            "MANAGER",
            "CANCELLED",
            "Reserva cancelada",
            "A reserva RSV-ABC123 no Hotel Mar foi cancelada pelo hotel.",
            "A reserva RSV-ABC123 no Hotel Mar foi cancelada pelo hotel.",
        ],
        [
            "CUSTOMER",
            "PARTIALLY_CANCELLED",
            "Quarto cancelado",
            "Um quarto da reserva RSV-ABC123 no Hotel Mar foi cancelado por você.",
            "Um quarto da reserva RSV-ABC123 no Hotel Mar foi cancelado pelo cliente.",
        ],
    ])(
        "notifies the customer and the managers of a cancellation by %s (RN040)",
        async (
            role,
            reservationStatus,
            title,
            customerMessage,
            managerMessage,
        ) => {
            const world = createWorld();

            await world.service.dispatchEvent(
                buildReservationEvent("RESERVATION_ROOM_CANCELLED", {
                    reservationRoomId: ROOM_ITEM_ID,
                    cancelledByUserId:
                        role === "MANAGER" ? OWNER_ID : CUSTOMER_ID,
                    cancelledByRole: role,
                    reservationStatus,
                    reason: "Manutenção no quarto",
                }),
                { jobId: JOB_ID },
            );

            const notifications = readNotifications(
                world.notificationRepository,
            );
            expect(notifications[0]).toMatchObject({
                userId: CUSTOMER_ID,
                type: "RESERVATION_ROOM_CANCELLED",
                title,
                message: customerMessage,
            });
            expect(notifications[1]).toMatchObject({
                userId: OWNER_ID,
                title,
                message: managerMessage,
            });
            expect(findEmail(world.emailQueue, CUSTOMER_ID)).toMatchObject({
                template: "RESERVATION_CANCELLED",
                data: {
                    reservation: RESERVATION_SUMMARY,
                    reason: "Manutenção no quarto",
                },
            });
            expect(
                findEmail(world.emailQueue, CO_MANAGER_ID).data.details,
            ).toContainEqual({
                label: "Motivo",
                value: "Manutenção no quarto",
            });
        },
    );

    it.each([
        [
            "STAY",
            "PENDING_PAYMENT",
            "A estadia da reserva RSV-ABC123 no Hotel Mar foi alterada. Conclua o pagamento da nova estadia.",
            "A estadia da reserva RSV-ABC123 no Hotel Mar foi alterada.",
        ],
        [
            "GUESTS",
            "CONFIRMED",
            "Os hóspedes da reserva RSV-ABC123 no Hotel Mar foram alterados.",
            "Os hóspedes da reserva RSV-ABC123 no Hotel Mar foram alterados.",
        ],
    ])(
        "notifies the customer and the managers of a %s change",
        async (
            changeType,
            reservationStatus,
            customerMessage,
            managerMessage,
        ) => {
            const world = createWorld();

            await world.service.dispatchEvent(
                buildReservationEvent("RESERVATION_CHANGED", {
                    changeType,
                    reservationStatus,
                }),
                { jobId: JOB_ID },
            );

            const notifications = readNotifications(
                world.notificationRepository,
            );
            expect(
                notifications.map(({ userId, message }) => [userId, message]),
            ).toEqual([
                [CUSTOMER_ID, customerMessage],
                [OWNER_ID, managerMessage],
                [CO_MANAGER_ID, managerMessage],
            ]);
            expect(findEmail(world.emailQueue, CUSTOMER_ID)).toMatchObject({
                template: "RESERVATION_CHANGED",
                data: { reservation: RESERVATION_SUMMARY },
            });
            expect(findEmail(world.emailQueue, OWNER_ID).template).toBe(
                "MANAGER_ALERT",
            );
        },
    );

    it("alerts the hotel managers and the administrators when the overbooking limit is reached (RN051)", async () => {
        const world = createWorld();

        const result = await world.service.dispatchEvent(
            {
                type: "OVERBOOKING_LIMIT_REACHED",
                unitId: UNIT_ID,
                reservationId: RESERVATION_ID,
                nights: ["2026-12-20", "2026-12-21"],
                occurredAt: OCCURRED_AT,
            },
            { jobId: JOB_ID },
        );

        expect(result).toEqual({ recipientCount: 4 });
        const notifications = readNotifications(world.notificationRepository);
        expect(notifications.map(({ userId }) => userId)).toEqual([
            OWNER_ID,
            CO_MANAGER_ID,
            ADMIN_ID,
            OTHER_ADMIN_ID,
        ]);
        expect(notifications[0]).toMatchObject({
            type: "OVERBOOKING_LIMIT_REACHED",
            title: "Limite de overbooking atingido",
            message:
                "A unidade Centro do Hotel Mar atingiu o limite de overbooking em 2 noites com a reserva RSV-ABC123.",
        });
        expect(findEmail(world.emailQueue, OWNER_ID)).toMatchObject({
            template: "MANAGER_ALERT",
            data: { path: `/manager/reservations/${RESERVATION_ID}` },
        });
        expect(findEmail(world.emailQueue, ADMIN_ID)).toMatchObject({
            template: "ADMIN_ALERT",
            data: { path: "/admin" },
        });
        expect(
            findEmail(world.emailQueue, ADMIN_ID).data.details,
        ).toContainEqual({ label: "Noites", value: "20/12/2026, 21/12/2026" });
    });

    it("notifies the review author when the hotel replies", async () => {
        const world = createWorld();

        const result = await world.service.dispatchEvent(
            {
                type: "REVIEW_REPLIED",
                reviewId: REVIEW_ID,
                replyId: REPLY_ID,
                hotelId: HOTEL_ID,
                reviewAuthorUserId: CUSTOMER_ID,
                managerUserId: OWNER_ID,
                occurredAt: OCCURRED_AT,
            },
            { jobId: JOB_ID },
        );

        expect(result).toEqual({ recipientCount: 1 });
        expect(
            world.reviewReplyRepository.findReplyForNotification,
        ).toHaveBeenCalledWith(REPLY_ID);
        expect(readNotifications(world.notificationRepository)).toEqual([
            expect.objectContaining({
                userId: CUSTOMER_ID,
                type: "REVIEW_REPLIED",
                title: "Sua avaliação recebeu uma resposta",
                message: "Hotel Mar respondeu à sua avaliação.",
                metadata: expect.objectContaining({
                    replyId: REPLY_ID,
                    reservationId: RESERVATION_ID,
                }),
            }),
        ]);
        expect(findEmail(world.emailQueue, CUSTOMER_ID)).toMatchObject({
            template: "REVIEW_REPLIED",
            data: {
                reservationId: RESERVATION_ID,
                hotelName: "Hotel Mar",
                reply: "Obrigado pela visita!",
            },
        });
    });

    it("skips an inactive customer", async () => {
        const world = createWorld({ activeIds: [OWNER_ID, CO_MANAGER_ID] });

        const result = await world.service.dispatchEvent(
            buildReservationEvent("RESERVATION_CHANGED", {
                changeType: "GUESTS",
                reservationStatus: "CONFIRMED",
            }),
            { jobId: JOB_ID },
        );

        expect(result).toEqual({ recipientCount: 2 });
        expect(findEmail(world.emailQueue, CUSTOMER_ID)).toBeUndefined();
    });

    it.each([
        ["the reservation no longer exists", { reservation: null }, {}],
        [
            "the overbooking unit is not in the reservation",
            {},
            {
                type: "OVERBOOKING_LIMIT_REACHED",
                unitId: HOTEL_ID,
                nights: ["2026-12-20"],
            },
        ],
    ])("fails permanently when %s", async (_, worldOptions, overrides) => {
        const world = createWorld(worldOptions);

        await expect(
            world.service.dispatchEvent(
                buildReservationEvent("RESERVATION_CHANGED", {
                    changeType: "GUESTS",
                    reservationStatus: "CONFIRMED",
                    ...overrides,
                }),
                { jobId: JOB_ID },
            ),
        ).rejects.toBeInstanceOf(PermanentJobError);
        expect(world.emailQueue.enqueue).not.toHaveBeenCalled();
    });

    it("fails permanently when the review reply no longer exists", async () => {
        const world = createWorld({ reply: null });

        await expect(
            world.service.dispatchEvent(
                {
                    type: "REVIEW_REPLIED",
                    reviewId: REVIEW_ID,
                    replyId: REPLY_ID,
                    hotelId: HOTEL_ID,
                    reviewAuthorUserId: CUSTOMER_ID,
                    managerUserId: OWNER_ID,
                    occurredAt: OCCURRED_AT,
                },
                { jobId: JOB_ID },
            ),
        ).rejects.toBeInstanceOf(PermanentJobError);
    });

    it.each(["REFUND_REQUESTED", "PAYMENT_CONFIRMED"])(
        "fails permanently on the event %s, which is not dispatched yet",
        async (type) => {
            const world = createWorld();

            await expect(
                world.service.dispatchEvent(buildReservationEvent(type), {
                    jobId: JOB_ID,
                }),
            ).rejects.toBeInstanceOf(PermanentJobError);
            expect(
                world.reservationRepository.findByIdWithHotel,
            ).not.toHaveBeenCalled();
        },
    );

    it("routes hotel events to the hotel dispatch", async () => {
        const world = createWorld();

        await world.service.dispatchEvent(buildEvent("HOTEL_APPROVED"), {
            jobId: JOB_ID,
        });

        expect(world.hotelRepository.findById).toHaveBeenCalledWith(HOTEL_ID);
    });
});

describe("refund notifications (doc 13)", () => {
    const REFUND_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

    function buildRefundEvent(status) {
        return {
            type: "REFUND_UPDATED",
            refundId: REFUND_ID,
            reservationId: RESERVATION_ID,
            reservationRoomId: ROOM_ITEM_ID,
            userId: CUSTOMER_ID,
            amount: "440.00",
            status,
            occurredAt: OCCURRED_AT,
        };
    }

    it("tells the customer that the refund was completed", async () => {
        const world = createWorld();

        const result = await world.service.dispatchEvent(
            buildRefundEvent("COMPLETED"),
            { jobId: JOB_ID },
        );

        expect(result).toEqual({ recipientCount: 1 });
        const [notification] = readNotifications(world.notificationRepository);
        expect(notification).toMatchObject({
            userId: CUSTOMER_ID,
            type: "REFUND_UPDATED",
            title: "Reembolso concluído",
            metadata: expect.objectContaining({
                refundId: REFUND_ID,
                reservationCode: "RSV-ABC123",
            }),
        });
        expect(findEmail(world.emailQueue, CUSTOMER_ID)).toMatchObject({
            template: "REFUND_UPDATED",
            data: {
                reservationId: RESERVATION_ID,
                reservationCode: "RSV-ABC123",
                amount: "440.00",
                status: "COMPLETED",
            },
        });
    });

    it("alerts the customer and the administrators of a failed refund", async () => {
        const world = createWorld();

        const result = await world.service.dispatchEvent(
            buildRefundEvent("FAILED"),
            { jobId: JOB_ID },
        );

        expect(result).toEqual({ recipientCount: 3 });
        expect(findEmail(world.emailQueue, ADMIN_ID)).toMatchObject({
            template: "ADMIN_ALERT",
            data: expect.objectContaining({
                title: "Reembolso não concluído",
                path: "/admin",
            }),
        });
        expect(findEmail(world.emailQueue, CUSTOMER_ID).data.status).toBe(
            "FAILED",
        );
    });

    it("fails permanently when the reservation is gone", async () => {
        const world = createWorld({ reservation: null });

        await expect(
            world.service.dispatchEvent(buildRefundEvent("COMPLETED"), {
                jobId: JOB_ID,
            }),
        ).rejects.toBeInstanceOf(PermanentJobError);
    });
});
