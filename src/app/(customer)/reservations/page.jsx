import { USER_ROLES } from "../../../constants/user-roles.js";
import { requirePageRole } from "../../../modules/auth/guards.js";
import {
    CustomerReservationList,
    ReservationTabsNav,
} from "../../../modules/reservations/components/customer-reservation-list.jsx";
import { parseReservationListQuery } from "../../../modules/reservations/reservation-labels.js";
import { reservationService } from "../../../services/reservation-service.js";

export const metadata = { title: "Minhas reservas | Reserva de Hotéis" };

export default async function CustomerReservationsPage({ searchParams }) {
    const customer = await requirePageRole([USER_ROLES.CUSTOMER]);
    const query = parseReservationListQuery(await searchParams);
    const result = await reservationService.listCustomerReservations(
        customer,
        query,
    );

    return (
        <section className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Minhas reservas
                </h1>
                <p className="text-muted-foreground text-sm">
                    Acompanhe suas estadias e os detalhes de cada reserva.
                </p>
            </header>
            <ReservationTabsNav tab={query.tab} />
            <CustomerReservationList
                items={result.items}
                tab={query.tab}
                page={query.page}
                pageSize={query.pageSize}
                total={result.total}
                now={new Date()}
            />
        </section>
    );
}
