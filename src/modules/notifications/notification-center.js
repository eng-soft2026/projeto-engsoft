import { DEFAULT_PAGE_SIZE } from "../../constants/pagination.js";
import { apiFetch } from "../../lib/api-client.js";

export const NOTIFICATIONS_PATH = "/notifications";
const API_PATH = "/api/notifications";

export function buildNotificationsHref(page, unreadOnly) {
    const params = new URLSearchParams({ page, unreadOnly });
    return `${NOTIFICATIONS_PATH}?${params}`;
}

export function fetchNotifications(
    { page = 1, pageSize = DEFAULT_PAGE_SIZE, unreadOnly = false },
    signal,
) {
    const params = new URLSearchParams({ page, pageSize, unreadOnly });
    return apiFetch(`${API_PATH}?${params}`, { signal });
}

export function markNotificationAsRead(id) {
    return apiFetch(`${API_PATH}/${encodeURIComponent(id)}/read`, {
        method: "POST",
    });
}

export function markAllNotificationsAsRead() {
    return apiFetch(`${API_PATH}/read-all`, { method: "POST" });
}
