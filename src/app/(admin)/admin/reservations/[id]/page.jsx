import { notFound } from "next/navigation";
import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { NotFoundError } from "../../../../../lib/errors.js";
import { requirePageRole } from "../../../../../modules/auth/guards.js";
import { AdminReservationDetail } from "../../../../../modules/reservations/components/admin-reservation-detail.jsx";
import { reservationParamsSchema } from "../../../../../schemas/reservation-schemas.js";
import { adminReservationService } from "../../../../../services/admin-reservation-service.js";

export const metadata = { title: "Detalhe da reserva | Reserva de Hotéis" };

async function loadReservation(admin, reservationId) {
    const params = reservationParamsSchema.safeParse({ id: reservationId });
    if (!params.success) {
        notFound();
    }
    try {
        return await adminReservationService.getReservation(
            admin,
            params.data.id,
        );
    } catch (error) {
        if (error instanceof NotFoundError) {
            notFound();
        }
        throw error;
    }
}

export default async function AdminReservationPage({ params }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { id } = await params;
    const { reservation, customer, payments } = await loadReservation(
        admin,
        id,
    );

    return (
        <AdminReservationDetail
            reservation={reservation}
            customer={customer}
            payments={payments}
            now={new Date()}
        />
    );
}
