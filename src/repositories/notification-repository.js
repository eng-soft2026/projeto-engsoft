import { getPrisma } from "../lib/prisma.js";

const NOTIFICATION_FIELDS = {
    id: true,
    type: true,
    title: true,
    message: true,
    metadata: true,
    isRead: true,
    createdAt: true,
};

function buildNotificationWhere(userId, unreadOnly) {
    return { userId, ...(unreadOnly ? { isRead: false } : {}) };
}

export function createNotificationRepository(getClient = getPrisma) {
    return Object.freeze({
        listForUser(userId, { unreadOnly, skip, take }, client = getClient()) {
            return client.notification.findMany({
                where: buildNotificationWhere(userId, unreadOnly),
                select: NOTIFICATION_FIELDS,
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                skip,
                take,
            });
        },

        countForUser(userId, unreadOnly, client = getClient()) {
            return client.notification.count({
                where: buildNotificationWhere(userId, unreadOnly),
            });
        },

        findForUser(userId, id, client = getClient()) {
            return client.notification.findFirst({
                where: { id, userId },
                select: { id: true },
            });
        },

        markAsRead(userId, id, client = getClient()) {
            return client.notification.updateMany({
                where: { id, userId, isRead: false },
                data: { isRead: true },
            });
        },

        markAllAsRead(userId, client = getClient()) {
            return client.notification.updateMany({
                where: { userId, isRead: false },
                data: { isRead: true },
            });
        },
    });
}

export const notificationRepository = createNotificationRepository();
