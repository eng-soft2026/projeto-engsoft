import { MapPin } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { buildDestinationHref } from "../../search/search-href.js";

export function formatCheckIns(count) {
    return count === 1 ? "1 hospedagem" : `${count} hospedagens`;
}

export function PopularDestinations({ destinations }) {
    if (destinations.length === 0) {
        return (
            <EmptyState
                icon={MapPin}
                title="Ainda não há destinos populares"
                description="Os destinos aparecem aqui conforme as hospedagens forem concluídas."
            />
        );
    }

    return (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {destinations.map((destination) => (
                <li key={`${destination.state}|${destination.city}`}>
                    <Link
                        href={buildDestinationHref(destination)}
                        className="rounded-card border-border bg-surface hover:bg-muted focus-visible:ring-ring flex flex-col gap-1 border p-4 shadow-sm transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                        <span className="text-foreground font-semibold">
                            {destination.city}, {destination.state}
                        </span>
                        <span className="text-muted-foreground text-sm">
                            {formatCheckIns(destination.checkIns)}
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}
