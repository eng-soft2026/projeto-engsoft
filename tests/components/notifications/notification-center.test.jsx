import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NotificationBell } from "../../../src/components/layout/notification-bell.jsx";
import { ApiError, apiFetch } from "../../../src/lib/api-client.js";
import { NotificationsView } from "../../../src/modules/notifications/components/notifications-view.jsx";
import { NotificationProvider } from "../../../src/modules/notifications/notification-provider.jsx";
import { renderWithUser } from "../../helpers/render.jsx";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("../../../src/lib/api-client.js", async (importOriginal) => ({
    ...(await importOriginal()),
    apiFetch: vi.fn(),
}));

const COUNTER_URL = "/api/notifications?page=1&pageSize=1&unreadOnly=true";
const NOTIFICATIONS_URL =
    "/api/notifications?page=1&pageSize=20&unreadOnly=false";
const ITEM = {
    id: "notice-1",
    title: "Reserva confirmada",
    message: "Sua reserva foi confirmada.",
    createdAt: "2026-12-09T12:00:00.000Z",
    isRead: false,
};

function renderCenter(page = 1, unreadOnly = false) {
    return renderWithUser(
        <NotificationProvider>
            <NotificationBell />
            <NotificationsView page={page} unreadOnly={unreadOnly} />
        </NotificationProvider>,
    );
}

function mockNotifications({ total = 1 } = {}) {
    let isRead = false;
    apiFetch.mockImplementation(async (path, options) => {
        if (options?.method === "POST") {
            isRead = true;
            return {};
        }

        const unreadCount = isRead ? 0 : 1;
        if (path === COUNTER_URL) {
            return { unreadCount };
        }
        return {
            items: [{ ...ITEM, isRead }],
            pageSize: 20,
            total,
            unreadCount,
        };
    });
}

describe("notification center", () => {
    let visibility;

    beforeEach(() => {
        visibility = vi
            .spyOn(document, "visibilityState", "get")
            .mockReturnValue("visible");
        apiFetch.mockReset();
        router.replace.mockReset();
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it("uses the paginated list and preserves the current filter in page links", async () => {
        mockNotifications({ total: 45 });
        renderCenter(2, true);

        expect(await screen.findByText(ITEM.message)).toBeInTheDocument();
        expect(apiFetch).toHaveBeenCalledWith(
            "/api/notifications?page=2&pageSize=20&unreadOnly=true",
            expect.objectContaining({ signal: expect.any(AbortSignal) }),
        );
        expect(screen.getByRole("link", { name: "Não lidas" })).toHaveAttribute(
            "aria-current",
            "page",
        );
        expect(
            screen.getByRole("link", { name: "Próxima página" }),
        ).toHaveAttribute("href", "/notifications?page=3&unreadOnly=true");
    });

    it.each([
        [
            "Marcar como lida: Reserva confirmada",
            "/api/notifications/notice-1/read",
        ],
        ["Marcar todas como lidas", "/api/notifications/read-all"],
    ])("updates the bell and the list after %s", async (label, path) => {
        mockNotifications();
        const { user } = renderCenter();
        expect(
            await screen.findByRole("link", {
                name: "Notificações não lidas: 1",
            }),
        ).toBeInTheDocument();

        await user.click(await screen.findByRole("button", { name: label }));

        expect(apiFetch).toHaveBeenCalledWith(path, { method: "POST" });
        await waitFor(() => {
            expect(
                screen.queryByRole("button", {
                    name: "Marcar como lida: Reserva confirmada",
                }),
            ).not.toBeInTheDocument();
            expect(
                screen.getByRole("link", { name: "Notificações" }),
            ).toBeInTheDocument();
        });
        expect(
            screen.getByRole("button", { name: "Marcar todas como lidas" }),
        ).toBeDisabled();
    });

    it("returns to the previous available page after reading its last unread item", async () => {
        let page = { items: [ITEM], pageSize: 20, total: 21, unreadCount: 21 };
        apiFetch.mockImplementation(async (path, options) => {
            if (options?.method === "POST") {
                page = { items: [], pageSize: 20, total: 20, unreadCount: 20 };
            }
            return path === COUNTER_URL
                ? { unreadCount: page.unreadCount }
                : page;
        });
        const { user } = renderCenter(2, true);

        await user.click(
            await screen.findByRole("button", {
                name: "Marcar como lida: Reserva confirmada",
            }),
        );

        await waitFor(() =>
            expect(router.replace).toHaveBeenCalledWith(
                "/notifications?page=1&unreadOnly=true",
            ),
        );
    });

    it("keeps the list and count after a failed mark operation", async () => {
        apiFetch.mockImplementation(async (path, options) => {
            if (options?.method === "POST") {
                throw new ApiError({
                    code: "NOTIFICATION_NOT_FOUND",
                    status: 404,
                });
            }
            return { items: [ITEM], pageSize: 20, total: 1, unreadCount: 1 };
        });
        const { user } = renderCenter();

        await user.click(
            await screen.findByRole("button", {
                name: "Marcar como lida: Reserva confirmada",
            }),
        );

        expect(await screen.findByRole("alert")).toHaveTextContent(
            "Notificação não encontrada.",
        );
        expect(screen.getByText(ITEM.message)).toBeInTheDocument();
        expect(
            screen.getByRole("link", { name: "Notificações não lidas: 1" }),
        ).toBeInTheDocument();
    });

    it("offers retry after an initial failure and shows an empty inbox", async () => {
        apiFetch.mockImplementation(async (path) => {
            if (path === NOTIFICATIONS_URL) {
                throw new ApiError({ code: "NETWORK_ERROR", status: 0 });
            }
            return { unreadCount: 0 };
        });
        const { user } = renderCenter();
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        apiFetch.mockResolvedValue({
            items: [],
            pageSize: 20,
            total: 0,
            unreadCount: 0,
        });

        await user.click(
            screen.getByRole("button", { name: "Atualizar notificações" }),
        );

        expect(
            await screen.findByText("Nenhuma notificação"),
        ).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("polls after 60 seconds only while visible and stops on unmount", async () => {
        vi.useFakeTimers();
        apiFetch.mockResolvedValue({ unreadCount: 2 });
        const { unmount } = renderWithUser(
            <NotificationProvider>
                <NotificationBell />
            </NotificationProvider>,
        );

        await act(async () => {});
        expect(apiFetch).toHaveBeenCalledTimes(1);
        expect(
            screen.getByRole("link", { name: "Notificações não lidas: 2" }),
        ).toBeInTheDocument();

        await act(async () => {
            await vi.advanceTimersByTimeAsync(59_999);
        });
        expect(apiFetch).toHaveBeenCalledTimes(1);

        apiFetch.mockRejectedValueOnce(new Error("Indisponível"));
        await act(async () => {
            await vi.advanceTimersByTimeAsync(1);
        });
        expect(apiFetch).toHaveBeenCalledTimes(2);
        expect(
            screen.getByRole("link", { name: "Notificações não lidas: 2" }),
        ).toBeInTheDocument();

        act(() => {
            visibility.mockReturnValue("hidden");
            document.dispatchEvent(new Event("visibilitychange"));
        });
        await act(async () => {
            await vi.advanceTimersByTimeAsync(60_000);
        });
        expect(apiFetch).toHaveBeenCalledTimes(2);

        apiFetch.mockResolvedValue({ unreadCount: 3 });
        await act(async () => {
            visibility.mockReturnValue("visible");
            document.dispatchEvent(new Event("visibilitychange"));
        });
        expect(apiFetch).toHaveBeenCalledTimes(3);
        expect(
            screen.getByRole("link", { name: "Notificações não lidas: 3" }),
        ).toBeInTheDocument();

        unmount();
        await act(async () => {
            await vi.advanceTimersByTimeAsync(60_000);
        });
        expect(apiFetch).toHaveBeenCalledTimes(3);
    });
});
