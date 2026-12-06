import { History } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { buildRecentSearchHref } from "../../search/search-href.js";

const ANY_DESTINATION_LABEL = "Qualquer destino";

export function formatGuests(count) {
    return count === 1 ? "1 hóspede" : `${count} hóspedes`;
}

export function formatStay({ checkIn, checkOut }) {
    return `${formatCalendarDate(checkIn)} a ${formatCalendarDate(checkOut)}`;
}

export function RecentSearches({ searches }) {
    if (searches.length === 0) {
        return (
            <EmptyState
                icon={History}
                title="Nenhuma pesquisa recente"
                description="Suas últimas pesquisas aparecem aqui."
            />
        );
    }

    return (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {searches.map((search) => (
                <li key={search.id}>
                    <Link
                        href={buildRecentSearchHref(search)}
                        className="rounded-card border-border bg-surface hover:bg-muted focus-visible:ring-ring flex flex-col gap-1 border p-4 shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                        <span className="text-foreground font-semibold">
                            {search.destination || ANY_DESTINATION_LABEL}
                        </span>
                        <span className="text-muted-foreground text-sm">
                            {formatStay(search)} · {formatGuests(search.guests)}
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}
