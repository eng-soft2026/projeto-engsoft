import { notFound } from "next/navigation";
import { getMediaLimits } from "../../../../config/media.js";
import { USER_ROLES } from "../../../../constants/user-roles.js";
import { NotFoundError } from "../../../../lib/errors.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { CustomerReservationDetail } from "../../../../modules/reservations/components/customer-reservation-detail.jsx";
import { reservationParamsSchema } from "../../../../schemas/reservation-schemas.js";
import { reservationService } from "../../../../services/reservation-service.js";

export const metadata = { title: "Detalhe da reserva | Reserva de Hotéis" };

async function loadReservation(customer, reservationId) {
    const params = reservationParamsSchema.safeParse({ id: reservationId });
    if (!params.success) {
        notFound();
    }
    try {
        return await reservationService.getReservation(
            customer,
            params.data.id,
        );
    } catch (error) {
        if (error instanceof NotFoundError) {
            notFound();
        }
        throw error;
    }
}

export default async function CustomerReservationPage({ params }) {
    const customer = await requirePageRole([USER_ROLES.CUSTOMER]);
    const { id } = await params;
    const reservation = await loadReservation(customer, id);

    return (
        <section className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <CustomerReservationDetail
                reservation={reservation}
                now={new Date()}
                mediaLimits={getMediaLimits()}
            />
        </section>
    );
}
