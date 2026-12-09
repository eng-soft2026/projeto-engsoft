import Link from "next/link";
import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { ADMIN_ANALYTICS_PATH } from "../admin-analytics-filters.js";

const CLEAR_LINK_CLASS =
    "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function AdminAnalyticsFilterForm({
    filters = {},
    period,
    periodError,
}) {
    return (
        <form
            method="get"
            action={ADMIN_ANALYTICS_PATH}
            aria-label="Filtrar indicadores"
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4"
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="De (check-in)">
                    <Input
                        id="admin-analytics-from"
                        type="date"
                        name="from"
                        defaultValue={filters.from ?? period?.from ?? ""}
                    />
                </FormField>
                <FormField
                    label="Até (check-out)"
                    hint="A noite desta data não entra no período."
                    error={periodError}
                >
                    <Input
                        id="admin-analytics-to"
                        type="date"
                        name="to"
                        defaultValue={filters.to ?? period?.to ?? ""}
                    />
                </FormField>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button type="submit">Filtrar</Button>
                <Link href={ADMIN_ANALYTICS_PATH} className={CLEAR_LINK_CLASS}>
                    Limpar filtros
                </Link>
            </div>
        </form>
    );
}
