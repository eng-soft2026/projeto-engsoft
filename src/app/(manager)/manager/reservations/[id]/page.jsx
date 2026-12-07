import { notFound } from "next/navigation";
import { USER_ROLES } from "../../../../../constants/user-roles.js";
import { NotFoundError } from "../../../../../lib/errors.js";
import { requirePageRole } from "../../../../../modules/auth/guards.js";
import { ManagerReservationDetail } from "../../../../../modules/reservations/components/manager-reservation-detail.jsx";
import { reservationParamsSchema } from "../../../../../schemas/reservation-schemas.js";
import { reservationService } from "../../../../../services/reservation-service.js";

export const metadata = { title: "Detalhe da reserva | Reserva de Hotéis" };

async function loadReservation(manager, reservationId) {
    const params = reservationParamsSchema.safeParse({ id: reservationId });
    if (!params.success) {
        notFound();
    }
    try {
        return await reservationService.getReservation(manager, params.data.id);
    } catch (error) {
        if (error instanceof NotFoundError) {
            notFound();
        }
        throw error;
    }
}

export default async function ManagerReservationPage({ params }) {
    const manager = await requirePageRole([USER_ROLES.MANAGER]);
    const { id } = await params;
    const reservation = await loadReservation(manager, id);

    return (
        <ManagerReservationDetail reservation={reservation} now={new Date()} />
    );
}
