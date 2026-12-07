import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { ManagerReviewsContent } from "../../../../modules/reviews/components/manager-reviews-content.jsx";
import { readManagerReviewQuery } from "../../../../modules/reviews/manager-review-labels.js";

export const metadata = { title: "Avaliações | Reserva de Hotéis" };

export default async function ManagerReviewsPage({ searchParams }) {
    const manager = await requirePageRole([USER_ROLES.MANAGER]);
    const query = readManagerReviewQuery(await searchParams);

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Avaliações
                </h1>
                <p className="text-muted-foreground text-sm">
                    Avaliações dos seus hotéis. Responda publicamente ou
                    denuncie uma avaliação ao administrador.
                </p>
            </header>
            <ManagerReviewsContent manager={manager} query={query} />
        </>
    );
}
