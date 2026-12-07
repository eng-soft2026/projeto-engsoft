import Link from "next/link";
import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { MANAGER_RESERVATIONS_PATH } from "../manager-reservation-filters.js";
import { RESERVATION_STATUS_OPTIONS } from "../reservation-labels.js";

const CLEAR_LINK_CLASS =
    "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function toOptions(items) {
    return items.map((item) => ({ value: item.id, label: item.name }));
}

export function ManagerReservationFilterForm({
    filters = {},
    periodError,
    hotels = [],
    units = [],
}) {
    return (
        <form
            method="get"
            action={MANAGER_RESERVATIONS_PATH}
            aria-label="Filtrar reservas"
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4"
        >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <FormField label="Hotel">
                    <Select
                        id="manager-reservations-hotel"
                        name="hotelId"
                        options={toOptions(hotels)}
                        defaultValue={filters.hotelId ?? ""}
                    />
                </FormField>
                <FormField
                    label="Unidade"
                    hint="Ao trocar de hotel, clique em Filtrar para ver as unidades."
                >
                    <Select
                        id="manager-reservations-unit"
                        name="unitId"
                        placeholder="Todas as unidades"
                        options={toOptions(units)}
                        defaultValue={filters.unitId ?? ""}
                    />
                </FormField>
                <FormField label="Status">
                    <Select
                        id="manager-reservations-status"
                        name="status"
                        placeholder="Todos os status"
                        options={RESERVATION_STATUS_OPTIONS}
                        defaultValue={filters.status ?? ""}
                    />
                </FormField>
                <FormField label="De (check-in)">
                    <Input
                        id="manager-reservations-from"
                        type="date"
                        name="from"
                        defaultValue={filters.from ?? ""}
                    />
                </FormField>
                <FormField
                    label="Até (check-out)"
                    hint="Mostra as estadias que passam pelo período."
                    error={periodError}
                >
                    <Input
                        id="manager-reservations-to"
                        type="date"
                        name="to"
                        defaultValue={filters.to ?? ""}
                    />
                </FormField>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button type="submit">Filtrar</Button>
                <Link
                    href={MANAGER_RESERVATIONS_PATH}
                    className={CLEAR_LINK_CLASS}
                >
                    Limpar filtros
                </Link>
            </div>
        </form>
    );
}
