import Link from "next/link";
import {
    Ban,
    Building2,
    Flag,
    TriangleAlert,
    UserCog,
    UserPlus,
} from "lucide-react";
import { Card } from "../../../components/ui/card.jsx";
import { HOTEL_STATUSES } from "../../../constants/hotel-statuses.js";
import { USER_ROLES } from "../../../constants/user-roles.js";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import {
    buildAdminHotelHref,
    buildAdminHotelsHref,
} from "../../hotels/admin-hotel-filters.js";
import { buildAdminUsersHref } from "../../users/admin-user-filters.js";

export const ADMIN_REPORTS_PATH = "/admin/reports";

export function formatDashboardPeriod({ from, to }) {
    return `${formatCalendarDate(from)} a ${formatCalendarDate(to)}`;
}

export function buildAdminDashboardCards(dashboard) {
    const newUsersHint = `Últimos 30 dias (${formatDashboardPeriod(dashboard.users.period)})`;
    return [
        {
            key: "newCustomers",
            label: "Novos clientes",
            value: dashboard.users.newCustomers,
            hint: newUsersHint,
            href: buildAdminUsersHref({ role: USER_ROLES.CUSTOMER }),
            icon: UserPlus,
        },
        {
            key: "newManagers",
            label: "Novos gestores",
            value: dashboard.users.newManagers,
            hint: newUsersHint,
            href: buildAdminUsersHref({ role: USER_ROLES.MANAGER }),
            icon: UserCog,
        },
        {
            key: "hotelsUnderReview",
            label: "Hotéis em análise",
            value: dashboard.hotels.underReview,
            hint: "Aguardando aprovação",
            href: buildAdminHotelsHref({
                filter: HOTEL_STATUSES.UNDER_REVIEW,
            }),
            icon: Building2,
        },
        {
            key: "pendingReports",
            label: "Denúncias pendentes",
            value: dashboard.reviewReports.pending,
            hint: "Avaliações denunciadas",
            href: ADMIN_REPORTS_PATH,
            icon: Flag,
        },
        {
            key: "blockedHotels",
            label: "Hotéis bloqueados",
            value: dashboard.hotels.blocked,
            hint: "Fora do catálogo público",
            href: buildAdminHotelsHref({ filter: HOTEL_STATUSES.BLOCKED }),
            icon: Ban,
        },
    ];
}

function DashboardCard({ card }) {
    const Icon = card.icon;
    return (
        <li>
            <Link
                href={card.href}
                className="rounded-card border-border bg-surface hover:border-primary focus-visible:ring-ring flex h-full flex-col gap-2 border p-4 shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
                <span className="text-muted-foreground flex items-center gap-2 text-sm font-medium">
                    <Icon aria-hidden="true" className="size-4" />
                    {card.label}
                </span>
                <span className="text-foreground text-3xl font-semibold">
                    {card.value}
                </span>
                <span className="text-muted-foreground text-xs">
                    {card.hint}
                </span>
            </Link>
        </li>
    );
}

function OverbookingAlertItem({ alert }) {
    return (
        <li className="border-border flex flex-col gap-1 border-t pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-0.5">
                <Link
                    href={buildAdminHotelHref(alert.hotelId)}
                    className="text-foreground font-medium underline-offset-2 hover:underline"
                >
                    {alert.hotelName}
                </Link>
                <span className="text-muted-foreground text-sm">
                    {alert.unitName} · noite de{" "}
                    <time dateTime={alert.date}>
                        {formatCalendarDate(alert.date)}
                    </time>
                </span>
            </div>
            <span className="text-warning text-sm font-medium">
                {alert.occupied} ocupados / {alert.physicalCapacity} físicos
            </span>
        </li>
    );
}

export function OverbookingAlert({ overbooking }) {
    if (overbooking.alerts.length === 0) {
        return null;
    }

    return (
        <Card
            role="alert"
            aria-labelledby="overbooking-alert-title"
            className="border-warning bg-warning-soft flex flex-col gap-3"
        >
            <div className="flex flex-col gap-1">
                <h2
                    id="overbooking-alert-title"
                    className="text-warning flex items-center gap-2 text-lg font-semibold"
                >
                    <TriangleAlert aria-hidden="true" className="size-5" />
                    Ocupação acima da capacidade física
                </h2>
                <p className="text-muted-foreground text-sm">
                    Unidades com mais quartos vendidos do que quartos físicos
                    nas próximas noites (
                    {formatDashboardPeriod(overbooking.period)}).
                </p>
            </div>
            <ul className="flex flex-col gap-3">
                {overbooking.alerts.map((alert) => (
                    <OverbookingAlertItem
                        key={`${alert.unitId}-${alert.date}`}
                        alert={alert}
                    />
                ))}
            </ul>
        </Card>
    );
}

export function AdminDashboardView({ dashboard }) {
    const cards = buildAdminDashboardCards(dashboard);
    return (
        <div className="flex flex-col gap-6">
            <OverbookingAlert overbooking={dashboard.overbooking} />
            <ul
                aria-label="Indicadores da plataforma"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
            >
                {cards.map((card) => (
                    <DashboardCard key={card.key} card={card} />
                ))}
            </ul>
        </div>
    );
}
