import { EMAIL_TEMPLATES } from "../constants/email.js";
import { USER_ROLES } from "../constants/user-roles.js";
import { HOTEL_EVENT_TYPES } from "../modules/hotels/hotel-events.js";
import { PermanentJobError } from "../modules/jobs/permanent-job-error.js";
import { emailQueue as defaultEmailQueue } from "../modules/notifications/email-queue.js";
import { NOTIFICATION_AUDIENCES } from "../modules/notifications/notification-audiences.js";
import { REFUND_EVENT_TYPES } from "../modules/payments/refund-events.js";
import {
    buildRefundUpdatedNotifications,
    buildReservationNotifications,
    buildReviewRepliedNotifications,
    hasReservationNotifications,
} from "../modules/notifications/reservation-notifications.js";
import { RESERVATION_EVENT_TYPES } from "../modules/reservations/reservation-events.js";
import { REVIEW_EVENT_TYPES } from "../modules/reviews/review-events.js";
import { hotelRepository as defaultHotelRepository } from "../repositories/hotel-repository.js";
import { notificationRepository as defaultNotificationRepository } from "../repositories/notification-repository.js";
import { reservationRepository as defaultReservationRepository } from "../repositories/reservation-repository.js";
import { reviewReplyRepository as defaultReviewReplyRepository } from "../repositories/review-reply-repository.js";
import { userRepository as defaultUserRepository } from "../repositories/user-repository.js";
import { createDeterministicUuid } from "../utils/deterministic-uuid.js";

function buildManagerEmail(template, hotel, extraData = {}) {
    return {
        template,
        data: { hotelId: hotel.id, hotelName: hotel.name, ...extraData },
    };
}

const HOTEL_NOTIFICATIONS = Object.freeze({
    [HOTEL_EVENT_TYPES.SUBMITTED]: {
        audience: NOTIFICATION_AUDIENCES.ADMINS,
        build: (hotel) => {
            const title = "Novo hotel para análise";
            const message = `O hotel ${hotel.name} foi enviado para análise.`;
            return {
                title,
                message,
                email: {
                    template: EMAIL_TEMPLATES.ADMIN_ALERT,
                    data: {
                        title,
                        message,
                        details: [{ label: "Hotel", value: hotel.name }],
                        path: `/admin/hotels/${hotel.id}`,
                    },
                },
            };
        },
    },
    [HOTEL_EVENT_TYPES.APPROVED]: {
        audience: NOTIFICATION_AUDIENCES.HOTEL_MANAGERS,
        build: (hotel) => ({
            title: "Hotel aprovado",
            message: `O hotel ${hotel.name} foi aprovado e publicado.`,
            email: buildManagerEmail(EMAIL_TEMPLATES.HOTEL_APPROVED, hotel),
        }),
    },
    [HOTEL_EVENT_TYPES.CHANGES_REQUESTED]: {
        audience: NOTIFICATION_AUDIENCES.HOTEL_MANAGERS,
        build: (hotel, event) => ({
            title: "Correções solicitadas",
            message: `O hotel ${hotel.name} voltou para rascunho com correções solicitadas pela administração.`,
            email: buildManagerEmail(
                EMAIL_TEMPLATES.HOTEL_CHANGES_REQUESTED,
                hotel,
                { reason: event.reason },
            ),
        }),
    },
    [HOTEL_EVENT_TYPES.BLOCKED]: {
        audience: NOTIFICATION_AUDIENCES.HOTEL_MANAGERS,
        build: (hotel, event) => ({
            title: "Hotel bloqueado",
            message: `O hotel ${hotel.name} foi bloqueado pela administração.`,
            email: buildManagerEmail(EMAIL_TEMPLATES.HOTEL_BLOCKED, hotel, {
                reason: event.reason,
            }),
        }),
    },
    [HOTEL_EVENT_TYPES.UNBLOCKED]: {
        audience: NOTIFICATION_AUDIENCES.HOTEL_MANAGERS,
        build: (hotel, event) => ({
            title: "Hotel desbloqueado",
            message: `O hotel ${hotel.name} foi desbloqueado pela administração.`,
            email: buildManagerEmail(EMAIL_TEMPLATES.HOTEL_UNBLOCKED, hotel, {
                status: event.toStatus,
                reason: event.reason,
            }),
        }),
    },
});

function listHotelManagerIds(hotel) {
    return [
        ...new Set([
            hotel.ownerUserId,
            ...hotel.managers.map(({ userId }) => userId),
        ]),
    ];
}

function buildMetadata(event) {
    return {
        hotelId: event.hotelId,
        fromStatus: event.fromStatus,
        toStatus: event.toStatus,
        reason: event.reason,
        occurredAt: event.occurredAt,
    };
}

function buildEventMetadata(event) {
    return Object.fromEntries(
        Object.entries(event).filter(([key]) => key !== "type"),
    );
}

function findEventUnit(reservation, unitId) {
    const units = reservation.rooms.map(({ room }) => room.unit);
    return unitId ? units.find(({ id }) => id === unitId) : units[0];
}

export function createNotificationDispatchService({
    hotelRepository = defaultHotelRepository,
    userRepository = defaultUserRepository,
    notificationRepository = defaultNotificationRepository,
    reservationRepository = defaultReservationRepository,
    reviewReplyRepository = defaultReviewReplyRepository,
    emailQueue = defaultEmailQueue,
} = {}) {
    async function listRecipientIds(audience, { hotel, customerId }) {
        if (audience === NOTIFICATION_AUDIENCES.ADMINS) {
            return userRepository.listActiveIds({ role: USER_ROLES.ADMIN });
        }
        const ids =
            audience === NOTIFICATION_AUDIENCES.CUSTOMER
                ? [customerId]
                : listHotelManagerIds(hotel);
        return userRepository.listActiveIds({ ids });
    }

    async function buildDeliveries(groups, context, { jobId, type, metadata }) {
        const seenUserIds = new Set();
        const deliveries = [];
        for (const { audience, title, message, email } of groups) {
            const users = await listRecipientIds(audience, context);
            for (const { id: userId } of users) {
                if (seenUserIds.has(userId)) {
                    continue;
                }
                seenUserIds.add(userId);
                deliveries.push({
                    notification: {
                        id: createDeterministicUuid(
                            jobId,
                            userId,
                            "notification",
                        ),
                        userId,
                        type,
                        title,
                        message,
                        metadata,
                    },
                    email,
                });
            }
        }
        return deliveries;
    }

    async function deliver(groups, context, { jobId, type, metadata }) {
        const deliveries = await buildDeliveries(groups, context, {
            jobId,
            type,
            metadata,
        });
        if (deliveries.length === 0) {
            return { recipientCount: 0 };
        }
        await notificationRepository.createManyIfAbsent(
            deliveries.map(({ notification }) => notification),
        );
        for (const { notification, email } of deliveries) {
            if (!email) {
                continue;
            }
            await emailQueue.enqueue(
                {
                    userId: notification.userId,
                    ...email,
                    notificationId: notification.id,
                },
                {
                    jobId: createDeterministicUuid(
                        jobId,
                        notification.userId,
                        "email",
                    ),
                },
            );
        }
        return { recipientCount: deliveries.length };
    }

    async function dispatchHotelEvent(event, { jobId }) {
        const definition = HOTEL_NOTIFICATIONS[event.type];
        if (!definition) {
            throw new PermanentJobError(`Unknown hotel event ${event.type}`);
        }
        const hotel = await hotelRepository.findById(event.hotelId);
        if (!hotel) {
            throw new PermanentJobError("Hotel not found");
        }
        const content = definition.build(hotel, event);
        return deliver(
            [{ audience: definition.audience, ...content }],
            { hotel },
            { jobId, type: event.type, metadata: buildMetadata(event) },
        );
    }

    async function dispatchReservationEvent(event, { jobId }) {
        if (!hasReservationNotifications(event.type)) {
            throw new PermanentJobError(
                `Unknown reservation event ${event.type}`,
            );
        }
        const reservation = await reservationRepository.findByIdWithHotel(
            event.reservationId,
        );
        const unit = reservation && findEventUnit(reservation, event.unitId);
        if (!unit) {
            throw new PermanentJobError("Reservation not found");
        }
        const groups = buildReservationNotifications({
            event,
            reservation,
            unit,
        });
        return deliver(
            groups,
            { hotel: unit.hotel, customerId: reservation.userId },
            {
                jobId,
                type: event.type,
                metadata: {
                    ...buildEventMetadata(event),
                    reservationCode: reservation.code,
                },
            },
        );
    }

    async function dispatchReviewEvent(event, { jobId }) {
        if (event.type !== REVIEW_EVENT_TYPES.REPLIED) {
            throw new PermanentJobError(`Unknown review event ${event.type}`);
        }
        const reply = await reviewReplyRepository.findReplyForNotification(
            event.replyId,
        );
        if (!reply) {
            throw new PermanentJobError("Review reply not found");
        }
        return deliver(
            buildReviewRepliedNotifications(reply),
            { customerId: reply.reviewAuthorUserId },
            {
                jobId,
                type: event.type,
                metadata: {
                    ...buildEventMetadata(event),
                    reservationId: reply.reservationId,
                },
            },
        );
    }

    async function dispatchRefundEvent(event, { jobId }) {
        if (event.type !== REFUND_EVENT_TYPES.UPDATED) {
            throw new PermanentJobError(`Unknown refund event ${event.type}`);
        }
        const reservation = await reservationRepository.findByIdWithHotel(
            event.reservationId,
        );
        if (!reservation) {
            throw new PermanentJobError("Reservation not found");
        }
        return deliver(
            buildRefundUpdatedNotifications({ event, reservation }),
            { customerId: reservation.userId },
            {
                jobId,
                type: event.type,
                metadata: {
                    ...buildEventMetadata(event),
                    reservationCode: reservation.code,
                },
            },
        );
    }

    function isEventOf(eventTypes, type) {
        return Object.values(eventTypes).includes(type);
    }

    async function dispatchEvent(event, options) {
        if (isEventOf(HOTEL_EVENT_TYPES, event.type)) {
            return dispatchHotelEvent(event, options);
        }
        if (isEventOf(RESERVATION_EVENT_TYPES, event.type)) {
            return dispatchReservationEvent(event, options);
        }
        if (isEventOf(REVIEW_EVENT_TYPES, event.type)) {
            return dispatchReviewEvent(event, options);
        }
        if (isEventOf(REFUND_EVENT_TYPES, event.type)) {
            return dispatchRefundEvent(event, options);
        }
        throw new PermanentJobError(`Unknown event ${event.type}`);
    }

    return Object.freeze({
        dispatchEvent,
        dispatchHotelEvent,
        dispatchRefundEvent,
        dispatchReservationEvent,
        dispatchReviewEvent,
    });
}

export const notificationDispatchService = createNotificationDispatchService();
