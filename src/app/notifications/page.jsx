import { requirePageAuth } from "../../modules/auth/guards.js";
import { NotificationsView } from "../../modules/notifications/components/notifications-view.jsx";
import { notificationQuerySchema } from "../../schemas/notification-schemas.js";

export const metadata = { title: "Notificações" };

export default async function NotificationsPage({ searchParams }) {
    await requirePageAuth();
    const { page, unreadOnly } = (await searchParams) ?? {};
    const query = notificationQuerySchema.safeParse({ page, unreadOnly });
    const currentPage = query.success ? query.data.page : 1;
    const showUnreadOnly = query.success && query.data.unreadOnly === true;

    return (
        <NotificationsView
            key={`${currentPage}:${showUnreadOnly}`}
            page={currentPage}
            unreadOnly={showUnreadOnly}
        />
    );
}
