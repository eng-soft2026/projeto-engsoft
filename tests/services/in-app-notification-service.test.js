import { describe, expect, it, vi } from "vitest";
import { createInAppNotificationService } from "../../src/services/in-app-notification-service.js";

function createService() {
    const notificationRepository = {
        listForUser: vi.fn().mockResolvedValue([{ id: "notification-1" }]),
        countForUser: vi.fn(async (_userId, unreadOnly) =>
            unreadOnly ? 2 : 3,
        ),
        markAsRead: vi.fn().mockResolvedValue({ count: 0 }),
        findForUser: vi.fn().mockResolvedValue(null),
        markAllAsRead: vi.fn().mockResolvedValue({ count: 2 }),
    };
    const service = createInAppNotificationService({ notificationRepository });
    return { service, notificationRepository };
}

describe("in-app notification service", () => {
    it.each([
        [false, 3],
        [true, 2],
    ])(
        "scopes page and counts to the user with unreadOnly=%s",
        async (unreadOnly, total) => {
            const { service, notificationRepository } = createService();
            const result = await service.listNotifications("user-1", {
                page: 2,
                pageSize: 1,
                unreadOnly,
            });

            expect(notificationRepository.listForUser).toHaveBeenCalledWith(
                "user-1",
                {
                    unreadOnly,
                    skip: 1,
                    take: 1,
                },
            );
            expect(notificationRepository.countForUser).toHaveBeenCalledWith(
                "user-1",
                true,
            );
            expect(notificationRepository.countForUser).toHaveBeenCalledTimes(
                unreadOnly ? 1 : 2,
            );
            expect(result).toEqual({
                items: [{ id: "notification-1" }],
                page: 2,
                pageSize: 1,
                total,
                unreadCount: 2,
            });
        },
    );

    it("accepts an already read notification for that recipient", async () => {
        const { service, notificationRepository } = createService();
        notificationRepository.findForUser.mockResolvedValue({
            id: "notification-1",
        });

        await expect(
            service.markAsRead("user-1", "notification-1"),
        ).resolves.toEqual({
            id: "notification-1",
            isRead: true,
        });
        expect(notificationRepository.findForUser).toHaveBeenCalledWith(
            "user-1",
            "notification-1",
        );
    });

    it("returns not found when the ID is not visible to the recipient", async () => {
        const { service } = createService();
        await expect(
            service.markAsRead("user-1", "notification-1"),
        ).rejects.toMatchObject({
            code: "NOTIFICATION_NOT_FOUND",
        });
    });

    it("returns the number of unread notifications marked for that user", async () => {
        const { service, notificationRepository } = createService();
        await expect(service.markAllAsRead("user-1")).resolves.toEqual({
            updatedCount: 2,
        });
        expect(notificationRepository.markAllAsRead).toHaveBeenCalledWith(
            "user-1",
        );
    });
});
