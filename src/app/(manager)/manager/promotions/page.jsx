import { BUSINESS_TIME_ZONE } from "../../../../constants/time-zone.js";
import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { ManagerPromotionsContent } from "../../../../modules/promotions/components/manager-promotions-content.jsx";
import { readManagerPromotionQuery } from "../../../../modules/promotions/promotion-labels.js";
import { getCalendarDateInTimeZone } from "../../../../utils/calendar-date.js";

export const metadata = { title: "Promoções | Reserva de Hotéis" };

export default async function ManagerPromotionsPage({ searchParams }) {
    const manager = await requirePageRole([USER_ROLES.MANAGER]);
    const query = readManagerPromotionQuery(await searchParams);
    const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Promoções
                </h1>
                <p className="text-muted-foreground text-sm">
                    Descontos por diária para o hotel, unidades, tipos de
                    acomodação ou quartos. Promoções não acumulam: cada quarto
                    recebe a que gerar o menor preço final.
                </p>
            </header>
            <ManagerPromotionsContent
                manager={manager}
                query={query}
                today={today}
            />
        </>
    );
}
