import { EMAIL_TEMPLATES } from "../constants/email.js";
import { USER_ROLES } from "../constants/user-roles.js";
import { HOTEL_EVENT_TYPES } from "../modules/hotels/hotel-events.js";
import { PermanentJobError } from "../modules/jobs/permanent-job-error.js";
import { emailQueue as defaultEmailQueue } from "../modules/notifications/email-queue.js";
import { hotelRepository as defaultHotelRepository } from "../repositories/hotel-repository.js";
import { notificationRepository as defaultNotificationRepository } from "../repositories/notification-repository.js";
import { userRepository as defaultUserRepository } from "../repositories/user-repository.js";
import { createDeterministicUuid } from "../utils/deterministic-uuid.js";

export const NOTIFICATION_AUDIENCES = Object.freeze({
    ADMINS: "ADMINS",
    HOTEL_MANAGERS: "HOTEL_MANAGERS",
});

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

export function createNotificationDispatchService({
    hotelRepository = defaultHotelRepository,
    userRepository = defaultUserRepository,
    notificationRepository = defaultNotificationRepository,
    emailQueue = defaultEmailQueue,
} = {}) {
    async function listRecipientIds(audience, hotel) {
        const filter =
            audience === NOTIFICATION_AUDIENCES.ADMINS
                ? { role: USER_ROLES.ADMIN }
                : { ids: listHotelManagerIds(hotel) };
        const users = await userRepository.listActiveIds(filter);
        return users.map(({ id }) => id);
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
        const recipientIds = await listRecipientIds(definition.audience, hotel);
        const { title, message, email } = definition.build(hotel, event);
        const notifications = recipientIds.map((userId) => ({
            id: createDeterministicUuid(jobId, userId, "notification"),
            userId,
            type: event.type,
            title,
            message,
            metadata: buildMetadata(event),
        }));
        if (notifications.length === 0) {
            return { recipientCount: 0 };
        }
        await notificationRepository.createManyIfAbsent(notifications);
        for (const notification of notifications) {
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
        return { recipientCount: notifications.length };
    }

    return Object.freeze({ dispatchHotelEvent });
}

export const notificationDispatchService = createNotificationDispatchService();
