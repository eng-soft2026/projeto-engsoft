import { X } from "lucide-react";
import Link from "next/link";

export function SearchFilterChips({ chips, clearHref }) {
    if (chips.length === 0) {
        return null;
    }

    return (
        <div className="flex flex-wrap items-center gap-2">
            <ul aria-label="Filtros ativos" className="flex flex-wrap gap-2">
                {chips.map((chip) => (
                    <li key={chip.key}>
                        <Link
                            href={chip.href}
                            aria-label={`Remover filtro ${chip.label}`}
                            className="bg-primary-soft text-primary hover:bg-muted focus-visible:ring-ring inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium focus-visible:ring-2 focus-visible:outline-none"
                        >
                            {chip.label}
                            <X aria-hidden="true" className="size-3" />
                        </Link>
                    </li>
                ))}
            </ul>
            <Link
                href={clearHref}
                className="text-primary focus-visible:ring-ring rounded-control text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
            >
                Limpar filtros
            </Link>
        </div>
    );
}
