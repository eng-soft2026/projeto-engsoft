import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { notificationRepository as defaultRepository } from "../repositories/notification-repository.js";

export function createInAppNotificationService({
    notificationRepository = defaultRepository,
} = {}) {
    async function listNotifications(
        userId,
        { page = 1, pageSize = DEFAULT_PAGE_SIZE, unreadOnly = false } = {},
    ) {
        const pagination = { page, pageSize };
        const skipTake = getSkipTake(pagination);
        const unreadCount = notificationRepository.countForUser(userId, true);
        const [items, total, unread] = await Promise.all([
            notificationRepository.listForUser(userId, {
                unreadOnly,
                ...skipTake,
            }),
            unreadOnly
                ? unreadCount
                : notificationRepository.countForUser(userId, false),
            unreadCount,
        ]);
        return {
            items,
            ...buildPageMeta({ ...pagination, total }),
            unreadCount: unread,
        };
    }

    async function markAsRead(userId, id) {
        const { count } = await notificationRepository.markAsRead(userId, id);
        if (
            count === 0 &&
            !(await notificationRepository.findForUser(userId, id))
        ) {
            throw new NotFoundError(
                ERROR_CODES.NOTIFICATION_NOT_FOUND,
                "Notificação não encontrada.",
            );
        }

        return { id, isRead: true };
    }

    async function markAllAsRead(userId) {
        const { count } = await notificationRepository.markAllAsRead(userId);
        return { updatedCount: count };
    }

    return Object.freeze({ listNotifications, markAsRead, markAllAsRead });
}

export const inAppNotificationService = createInAppNotificationService();
