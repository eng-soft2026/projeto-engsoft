import {
    Ban,
    BedDouble,
    CalendarCheck,
    Clock,
    LogIn,
    Percent,
    Receipt,
    TriangleAlert,
    UserX,
    Wallet,
} from "lucide-react";
import { Card } from "../../../components/ui/card.jsx";
import {
    calendarDateToDate,
    dateToCalendarDate,
    formatCalendarDate,
} from "../../../utils/calendar-date.js";
import { formatPrice } from "../../room-types/room-type-labels.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function getLastNight(checkOut) {
    return dateToCalendarDate(
        new Date(calendarDateToDate(checkOut).getTime() - MS_PER_DAY),
    );
}

export function formatManagerDashboardPeriod({ from, to }) {
    return `Noites de ${formatCalendarDate(from)} a ${formatCalendarDate(getLastNight(to))}`;
}

function formatRate(rate) {
    return `${rate.replace(".", ",")}%`;
}

export function buildManagerDashboardCards(dashboard) {
    const { reservations, revenue, occupancy } = dashboard;
    return [
        {
            key: "checkInsToday",
            label: "Check-ins hoje",
            value: reservations.checkInsToday,
            hint: "Quartos confirmados com entrada hoje",
            icon: LogIn,
        },
        {
            key: "occupancy",
            label: "Ocupação",
            value: formatRate(occupancy.rate),
            hint: `${occupancy.soldNights} de ${occupancy.availableNights} noites vendidas`,
            icon: Percent,
        },
        {
            key: "pendingPayments",
            label: "Pagamentos pendentes",
            value: reservations.pendingPayments,
            hint: "Quartos aguardando pagamento, com hold ativo",
            icon: Clock,
        },
        {
            key: "reservations",
            label: "Reservas",
            value: reservations.count,
            hint: "Confirmadas ou concluídas, com check-in no período",
            icon: CalendarCheck,
        },
        {
            key: "cancellations",
            label: "Cancelamentos",
            value: reservations.cancellations,
            hint: "Quartos cancelados, com check-in no período",
            icon: Ban,
        },
        {
            key: "noShows",
            label: "No-shows",
            value: reservations.noShows,
            hint: "Quartos sem comparecimento, com check-in no período",
            icon: UserX,
        },
        {
            key: "grossAmount",
            label: "Receita bruta",
            value: formatPrice(revenue.grossAmount),
            hint: `Comissão da plataforma: ${formatPrice(revenue.platformCommission)}`,
            icon: Wallet,
        },
        {
            key: "netAmount",
            label: "Receita líquida",
            value: formatPrice(revenue.netAmount),
            hint: "Receita bruta menos a comissão",
            icon: Wallet,
        },
        {
            key: "averageTicket",
            label: "Ticket médio",
            value: formatPrice(revenue.averageTicket),
            hint: "Receita bruta por reserva",
            icon: Receipt,
        },
    ];
}

function DashboardCard({ card }) {
    const Icon = card.icon;
    return (
        <li className="rounded-card border-border bg-surface flex h-full flex-col gap-2 border p-4 shadow-sm">
            <span className="text-muted-foreground flex items-center gap-2 text-sm font-medium">
                <Icon aria-hidden="true" className="size-4" />
                {card.label}
            </span>
            <span className="text-foreground text-3xl font-semibold">
                {card.value}
            </span>
            <span className="text-muted-foreground text-xs">{card.hint}</span>
        </li>
    );
}

export function ManagerOverbookingAlert({ alerts }) {
    if (alerts.length === 0) {
        return null;
    }

    return (
        <Card
            role="alert"
            aria-labelledby="manager-overbooking-alert-title"
            className="border-warning bg-warning-soft flex flex-col gap-3"
        >
            <h2
                id="manager-overbooking-alert-title"
                className="text-warning flex items-center gap-2 text-lg font-semibold"
            >
                <TriangleAlert aria-hidden="true" className="size-5" />
                Ocupação acima da capacidade física
            </h2>
            <ul className="flex flex-col gap-3">
                {alerts.map((alert) => (
                    <li
                        key={`${alert.unitId}-${alert.date}`}
                        className="border-border flex flex-col gap-1 border-t pt-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                        <span className="text-foreground text-sm">
                            {alert.unitName} · noite de{" "}
                            <time dateTime={alert.date}>
                                {formatCalendarDate(alert.date)}
                            </time>
                        </span>
                        <span className="text-warning text-sm font-medium">
                            {alert.occupied} ocupados / {alert.physicalCapacity}{" "}
                            físicos
                        </span>
                    </li>
                ))}
            </ul>
        </Card>
    );
}

function TopRooms({ rooms }) {
    return (
        <Card className="flex flex-col gap-3">
            <h2 className="text-foreground flex items-center gap-2 text-lg font-semibold">
                <BedDouble aria-hidden="true" className="size-5" />
                Quartos mais reservados
            </h2>
            {rooms.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                    Nenhuma reserva no período.
                </p>
            ) : (
                <ol className="flex flex-col gap-2">
                    {rooms.map((room) => (
                        <li
                            key={room.roomId}
                            className="border-border flex items-center justify-between gap-2 border-t pt-2 text-sm"
                        >
                            <span className="text-foreground">
                                Quarto {room.number} · {room.roomTypeName} ·{" "}
                                {room.unitName}
                            </span>
                            <span className="text-muted-foreground">
                                {room.reservations}{" "}
                                {room.reservations === 1
                                    ? "reserva"
                                    : "reservas"}
                            </span>
                        </li>
                    ))}
                </ol>
            )}
        </Card>
    );
}

export function ManagerDashboardView({ dashboard }) {
    const cards = buildManagerDashboardCards(dashboard);
    return (
        <div className="flex flex-col gap-6">
            <p className="text-muted-foreground text-sm">
                {formatManagerDashboardPeriod(dashboard.period)}
            </p>
            <ManagerOverbookingAlert alerts={dashboard.overbooking.alerts} />
            <ul
                aria-label="Indicadores dos hotéis"
                className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
            >
                {cards.map((card) => (
                    <DashboardCard key={card.key} card={card} />
                ))}
            </ul>
            <TopRooms rooms={dashboard.topRooms} />
        </div>
    );
}
