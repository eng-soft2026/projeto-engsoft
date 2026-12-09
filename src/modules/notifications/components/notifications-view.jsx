"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useReducer, useState } from "react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Button } from "../../../components/ui/button.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { Pagination, countPages } from "../../../components/ui/pagination.jsx";
import { Spinner } from "../../../components/ui/spinner.jsx";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import { joinClassNames } from "../../../utils/class-names.js";
import {
    buildNotificationsHref,
    fetchNotifications,
    markAllNotificationsAsRead,
    markNotificationAsRead,
} from "../notification-center.js";
import { useNotificationCenter } from "../notification-provider.jsx";

const FILTERS = [
    { unreadOnly: false, label: "Todas" },
    { unreadOnly: true, label: "Não lidas" },
];

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
});

function NotificationFilters({ unreadOnly }) {
    return (
        <nav aria-label="Filtrar notificações" className="flex flex-wrap gap-2">
            {FILTERS.map((filter) => {
                const isCurrent = unreadOnly === filter.unreadOnly;
                return (
                    <Link
                        key={filter.label}
                        href={buildNotificationsHref(1, filter.unreadOnly)}
                        aria-current={isCurrent ? "page" : undefined}
                        className={joinClassNames(
                            "rounded-control focus-visible:ring-ring inline-flex h-9 items-center border px-3 text-sm font-medium focus-visible:ring-2 focus-visible:outline-none",
                            isCurrent
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-surface text-foreground hover:bg-muted",
                        )}
                    >
                        {filter.label}
                    </Link>
                );
            })}
        </nav>
    );
}

function NotificationItem({ item, isSaving, onRead }) {
    return (
        <Card
            as="li"
            className="flex flex-col gap-3 sm:flex-row sm:justify-between"
        >
            <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{item.title}</CardTitle>
                    {!item.isRead && <Badge tone="info">Não lida</Badge>}
                </div>
                <p className="text-foreground text-sm wrap-break-word">
                    {item.message}
                </p>
                <time
                    className="text-muted-foreground text-xs"
                    dateTime={item.createdAt}
                >
                    {dateFormatter.format(new Date(item.createdAt))}
                </time>
            </div>
            {!item.isRead && (
                <Button
                    variant="secondary"
                    size="sm"
                    className="shrink-0 self-start"
                    disabled={isSaving}
                    aria-label={`Marcar como lida: ${item.title}`}
                    onClick={onRead}
                >
                    Marcar como lida
                </Button>
            )}
        </Card>
    );
}

export function NotificationsView({ page, unreadOnly }) {
    const router = useRouter();
    const { refreshUnreadCount } = useNotificationCenter();
    const [result, setResult] = useState(null);
    const [error, setError] = useState("");
    const [isSaving, setIsSaving] = useState(false);
    const [revision, reload] = useReducer((value) => value + 1, 0);

    useEffect(() => {
        const controller = new AbortController();

        async function loadPage() {
            try {
                const data = await fetchNotifications(
                    { page, unreadOnly },
                    controller.signal,
                );
                if (controller.signal.aborted) {
                    return;
                }
                const lastPage = countPages(data);
                if (page > lastPage) {
                    router.replace(
                        buildNotificationsHref(lastPage, unreadOnly),
                    );
                    return;
                }
                setResult(data);
                setError("");
            } catch (failure) {
                if (!controller.signal.aborted) {
                    setError(resolveErrorMessage(failure));
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsSaving(false);
                }
            }
        }

        void loadPage();
        return () => controller.abort();
    }, [page, unreadOnly, revision, router]);

    async function markRead(action) {
        setIsSaving(true);
        setError("");
        try {
            await action();
            refreshUnreadCount();
            reload();
        } catch (failure) {
            setError(resolveErrorMessage(failure));
            setIsSaving(false);
        }
    }

    return (
        <div className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-foreground text-2xl font-semibold">
                    Notificações
                </h1>
                <Button
                    variant="secondary"
                    disabled={isSaving || !result?.unreadCount}
                    onClick={() => markRead(markAllNotificationsAsRead)}
                >
                    Marcar todas como lidas
                </Button>
            </div>
            <NotificationFilters unreadOnly={unreadOnly} />
            <FormError message={error} />
            {error && (
                <Button
                    className="self-start"
                    variant="secondary"
                    onClick={reload}
                >
                    Atualizar notificações
                </Button>
            )}
            {!result && !error && <Spinner label="Carregando notificações" />}
            {result?.items.length === 0 && (
                <EmptyState
                    title={
                        unreadOnly
                            ? "Nenhuma notificação não lida"
                            : "Nenhuma notificação"
                    }
                />
            )}
            {result?.items.length > 0 && (
                <>
                    <ul className="flex flex-col gap-3">
                        {result.items.map((item) => (
                            <NotificationItem
                                key={item.id}
                                item={item}
                                isSaving={isSaving}
                                onRead={() =>
                                    markRead(() =>
                                        markNotificationAsRead(item.id),
                                    )
                                }
                            />
                        ))}
                    </ul>
                    <Pagination
                        page={page}
                        pageSize={result.pageSize}
                        total={result.total}
                        buildHref={(targetPage) =>
                            buildNotificationsHref(targetPage, unreadOnly)
                        }
                    />
                </>
            )}
        </div>
    );
}
