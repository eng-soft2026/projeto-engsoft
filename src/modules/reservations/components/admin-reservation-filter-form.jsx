import Link from "next/link";
import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { ADMIN_RESERVATIONS_PATH } from "../admin-reservation-filters.js";
import { RESERVATION_STATUS_OPTIONS } from "../reservation-labels.js";

const CLEAR_LINK_CLASS =
    "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function AdminReservationFilterForm({ filters = {} }) {
    return (
        <form
            method="get"
            action={ADMIN_RESERVATIONS_PATH}
            aria-label="Filtrar reservas"
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4 sm:flex-row sm:items-end"
        >
            <FormField label="Status" className="sm:w-64">
                <Select
                    id="admin-reservations-status"
                    name="status"
                    placeholder="Todos os status"
                    options={RESERVATION_STATUS_OPTIONS}
                    defaultValue={filters.status ?? ""}
                />
            </FormField>
            <FormField label="Código" className="sm:w-48">
                <Input
                    id="admin-reservations-code"
                    name="code"
                    maxLength={8}
                    defaultValue={filters.code ?? ""}
                />
            </FormField>
            <div className="flex flex-wrap gap-2">
                <Button type="submit">Filtrar</Button>
                <Link
                    href={ADMIN_RESERVATIONS_PATH}
                    className={CLEAR_LINK_CLASS}
                >
                    Limpar
                </Link>
            </div>
        </form>
    );
}
