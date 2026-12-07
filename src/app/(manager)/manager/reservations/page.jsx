import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { ManagerReservationsContent } from "../../../../modules/reservations/components/manager-reservations-content.jsx";
import { readManagerReservationQuery } from "../../../../modules/reservations/manager-reservation-filters.js";

export const metadata = { title: "Reservas | Reserva de Hotéis" };

export default async function ManagerReservationsPage({ searchParams }) {
    const manager = await requirePageRole([USER_ROLES.MANAGER]);
    const query = readManagerReservationQuery(await searchParams);

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Reservas
                </h1>
                <p className="text-muted-foreground text-sm">
                    Reservas dos seus hotéis. Filtre por hotel, unidade, status
                    e período.
                </p>
            </header>
            <ManagerReservationsContent manager={manager} query={query} />
        </>
    );
}
