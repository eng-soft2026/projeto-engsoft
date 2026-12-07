import Link from "next/link";
import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { MANAGER_DASHBOARD_PATH } from "../manager-dashboard-filters.js";

const CLEAR_LINK_CLASS =
    "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

const HOTEL_DEPENDENT_HINT = "Selecione um hotel e clique em Filtrar.";

function toOptions(items) {
    return items.map((item) => ({ value: item.id, label: item.name }));
}

function toRoomTypeOptions(roomTypes) {
    return roomTypes.map((roomType) => ({
        value: roomType.id,
        label: roomType.isActive ? roomType.name : `${roomType.name} (inativo)`,
    }));
}

export function ManagerDashboardFilterForm({
    filters = {},
    period,
    periodError,
    hotels = [],
    units = [],
    roomTypes = [],
}) {
    const hasHotel = Boolean(filters.hotelId);
    const dependentHint = hasHotel ? undefined : HOTEL_DEPENDENT_HINT;
    return (
        <form
            method="get"
            action={MANAGER_DASHBOARD_PATH}
            aria-label="Filtrar indicadores"
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4"
        >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <FormField label="Hotel">
                    <Select
                        id="manager-dashboard-hotel"
                        name="hotelId"
                        placeholder="Todos os hotéis"
                        options={toOptions(hotels)}
                        defaultValue={filters.hotelId ?? ""}
                    />
                </FormField>
                <FormField label="Unidade" hint={dependentHint}>
                    <Select
                        id="manager-dashboard-unit"
                        name="unitId"
                        placeholder="Todas as unidades"
                        options={toOptions(units)}
                        defaultValue={filters.unitId ?? ""}
                        disabled={!hasHotel}
                    />
                </FormField>
                <FormField label="Tipo de acomodação" hint={dependentHint}>
                    <Select
                        id="manager-dashboard-room-type"
                        name="roomTypeId"
                        placeholder="Todos os tipos"
                        options={toRoomTypeOptions(roomTypes)}
                        defaultValue={filters.roomTypeId ?? ""}
                        disabled={!hasHotel}
                    />
                </FormField>
                <FormField label="De (check-in)">
                    <Input
                        id="manager-dashboard-from"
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
                        id="manager-dashboard-to"
                        type="date"
                        name="to"
                        defaultValue={filters.to ?? period?.to ?? ""}
                    />
                </FormField>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button type="submit">Filtrar</Button>
                <Link
                    href={MANAGER_DASHBOARD_PATH}
                    className={CLEAR_LINK_CLASS}
                >
                    Limpar filtros
                </Link>
            </div>
        </form>
    );
}
