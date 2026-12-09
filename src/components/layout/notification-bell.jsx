"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { Badge } from "../ui/badge.jsx";
import { NOTIFICATIONS_PATH } from "../../modules/notifications/notification-center.js";
import { useNotificationCenter } from "../../modules/notifications/notification-provider.jsx";

export function NotificationBell() {
    const { unreadCount } = useNotificationCenter();
    const label =
        unreadCount > 0
            ? `Notificações não lidas: ${unreadCount}`
            : "Notificações";

    return (
        <Link
            href={NOTIFICATIONS_PATH}
            aria-label={label}
            className="rounded-control text-foreground hover:bg-muted focus-visible:ring-ring inline-flex h-10 min-w-10 items-center justify-center gap-1 px-2 focus-visible:ring-2 focus-visible:outline-none"
        >
            <Bell aria-hidden="true" className="size-5" />
            {unreadCount > 0 && (
                <Badge tone="info" aria-hidden="true" className="px-1.5">
                    {unreadCount}
                </Badge>
            )}
        </Link>
    );
}
