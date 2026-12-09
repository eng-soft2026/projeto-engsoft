"use client";

import {
    createContext,
    useContext,
    useEffect,
    useReducer,
    useState,
} from "react";
import { fetchNotifications } from "./notification-center.js";

const POLL_INTERVAL_MS = 60_000;
const NotificationContext = createContext({ unreadCount: 0 });

export function useNotificationCenter() {
    return useContext(NotificationContext);
}

export function NotificationProvider({ children }) {
    const [unreadCount, setUnreadCount] = useState(0);
    const [revision, refreshUnreadCount] = useReducer((value) => value + 1, 0);

    useEffect(() => {
        let controller;
        let interval;

        async function loadUnreadCount() {
            controller?.abort();
            const request = new AbortController();
            controller = request;
            try {
                const result = await fetchNotifications(
                    { pageSize: 1, unreadOnly: true },
                    request.signal,
                );
                if (!request.signal.aborted) {
                    setUnreadCount(result.unreadCount);
                }
            } catch {
                return;
            }
        }

        function pausePolling() {
            clearInterval(interval);
            controller?.abort();
        }

        function syncVisibility() {
            pausePolling();
            if (document.visibilityState === "visible") {
                void loadUnreadCount();
                interval = setInterval(loadUnreadCount, POLL_INTERVAL_MS);
            }
        }

        syncVisibility();
        document.addEventListener("visibilitychange", syncVisibility);
        return () => {
            document.removeEventListener("visibilitychange", syncVisibility);
            pausePolling();
        };
    }, [revision]);

    return (
        <NotificationContext.Provider
            value={{ unreadCount, refreshUnreadCount }}
        >
            {children}
        </NotificationContext.Provider>
    );
}
