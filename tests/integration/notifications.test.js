import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/api/notifications/route.js";
import { POST as markAsRead } from "../../src/app/api/notifications/[id]/read/route.js";
import { POST as markAllAsRead } from "../../src/app/api/notifications/read-all/route.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { auth } from "../../src/modules/auth/auth.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import { createUser } from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

vi.mock("../../src/modules/auth/auth.js", () => ({ auth: vi.fn() }));

const URL = "http://localhost/api/notifications";
const MISSING_ID = "00000000-0000-4000-8000-000000000000";

function createNotification(userId, overrides = {}) {
    return getPrisma().notification.create({
        data: {
            userId,
            type: "HOTEL_APPROVED",
            title: "Notificação de teste",
            message: "Uma notificação interna.",
            metadata: {},
            ...overrides,
        },
    });
}

function readNotification(id, claimedUserId) {
    return markAsRead(
        new Request(`${URL}/${id}/read?userId=${claimedUserId}`, {
            method: "POST",
        }),
        { params: Promise.resolve({ id }) },
    );
}

describe("notification routes against MySQL", () => {
    let owner;
    let other;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createUser({ role: USER_ROLES.ADMIN });
        other = await createUser({ role: USER_ROLES.CUSTOMER });
        auth.mockReset().mockResolvedValue({ user: { id: owner.id } });
    });

    it("paginates the session user's notifications and counts unread items independently", async () => {
        const olderUnread = await createNotification(owner.id, {
            createdAt: new Date("2026-10-01T00:00:00Z"),
        });
        await createNotification(owner.id, {
            createdAt: new Date("2026-10-02T00:00:00Z"),
        });
        const newestRead = await createNotification(owner.id, {
            createdAt: new Date("2026-10-03T00:00:00Z"),
            isRead: true,
        });
        await createNotification(other.id, {
            createdAt: new Date("2026-10-04T00:00:00Z"),
        });

        const all = await GET(
            new Request(
                `${URL}?pageSize=1&unreadOnly=false&userId=${other.id}`,
            ),
        );
        expect(all.status).toBe(200);
        const { data } = await all.json();
        expect(data).toMatchObject({
            items: [{ id: newestRead.id, isRead: true }],
            page: 1,
            pageSize: 1,
            total: 3,
            unreadCount: 2,
        });
        expect(data.items[0]).not.toHaveProperty("userId");

        const unread = await GET(
            new Request(`${URL}?page=2&pageSize=1&unreadOnly=true`),
        );
        expect(unread.status).toBe(200);
        expect(await unread.json()).toMatchObject({
            data: {
                items: [{ id: olderUnread.id, isRead: false }],
                page: 2,
                pageSize: 1,
                total: 2,
                unreadCount: 2,
            },
        });
    });

    it("marks only a notification addressed to the session user and is idempotent", async () => {
        const own = await createNotification(owner.id);
        const foreign = await createNotification(other.id);

        for (const id of [foreign.id, MISSING_ID]) {
            const response = await readNotification(id, other.id);
            expect(response.status).toBe(404);
            expect(await response.json()).toMatchObject({
                error: { code: "NOTIFICATION_NOT_FOUND" },
            });
        }

        const first = await readNotification(own.id, other.id);
        const second = await readNotification(own.id, other.id);
        for (const response of [first, second]) {
            expect(response.status).toBe(200);
            expect(await response.json()).toEqual({
                success: true,
                data: { id: own.id, isRead: true },
            });
        }

        const unread = await getPrisma().notification.findMany({
            where: { isRead: false },
        });
        expect(unread.map(({ id }) => id)).toEqual([foreign.id]);
    });

    it("marks all and only the session user's unread notifications", async () => {
        await createNotification(owner.id);
        await createNotification(owner.id);
        await createNotification(owner.id, { isRead: true });
        const foreign = await createNotification(other.id);

        for (const updatedCount of [2, 0]) {
            const response = await markAllAsRead(
                new Request(`${URL}/read-all?userId=${other.id}`, {
                    method: "POST",
                    body: JSON.stringify({ userId: other.id }),
                }),
            );
            expect(response.status).toBe(200);
            expect(await response.json()).toEqual({
                success: true,
                data: { updatedCount },
            });
        }

        const unread = await getPrisma().notification.findMany({
            where: { isRead: false },
        });
        expect(unread.map(({ id }) => id)).toEqual([foreign.id]);
    });

    it.each(["unreadOnly=1", "pageSize=101"])(
        "rejects invalid query %s",
        async (query) => {
            const response = await GET(new Request(`${URL}?${query}`));
            expect(response.status).toBe(400);
            expect(await response.json()).toMatchObject({
                error: { code: "VALIDATION_ERROR" },
            });
        },
    );

    it("rejects an invalid notification ID", async () => {
        expect((await readNotification("invalid", owner.id)).status).toBe(400);
    });
});
