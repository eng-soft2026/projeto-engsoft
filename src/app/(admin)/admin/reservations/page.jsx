import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { readAdminReservationQuery } from "../../../../modules/reservations/admin-reservation-filters.js";
import { AdminReservationFilterForm } from "../../../../modules/reservations/components/admin-reservation-filter-form.jsx";
import { AdminReservationList } from "../../../../modules/reservations/components/admin-reservation-list.jsx";
import { adminReservationService } from "../../../../services/admin-reservation-service.js";

export const metadata = { title: "Reservas | Reserva de Hotéis" };

export default async function AdminReservationsPage({ searchParams }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { status, code, page, pageSize } = readAdminReservationQuery(
        await searchParams,
    );
    const filters = { status, code };
    const result = await adminReservationService.listReservations(admin, {
        ...filters,
        page,
        pageSize,
    });

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Reservas
                </h1>
                <p className="text-muted-foreground text-sm">
                    Reservas de todos os hotéis, das mais recentes para as mais
                    antigas. Alterar uma reserva exige motivo e fica registrado
                    na auditoria.
                </p>
            </header>
            <AdminReservationFilterForm filters={filters} />
            <AdminReservationList
                items={result.items}
                filters={filters}
                page={page}
                pageSize={pageSize}
                total={result.total}
                now={new Date()}
            />
        </>
    );
}
