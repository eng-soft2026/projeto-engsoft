import { MessageSquareText } from "lucide-react";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { buildManagerReviewsHref } from "../manager-review-labels.js";
import { formatReviewCount } from "../review-labels.js";
import {
    ManagerReviewActions,
    ManagerReviewBadges,
} from "./manager-review-actions.jsx";
import { ReviewCard } from "./review-card.jsx";

export function ManagerReviewList({ hotel, result }) {
    if (result.total === 0) {
        return (
            <EmptyState
                icon={MessageSquareText}
                title="Nenhuma avaliação ainda"
                description={`As avaliações de ${hotel.name} aparecem aqui depois das primeiras estadias concluídas.`}
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <p className="text-muted-foreground text-sm">
                {formatReviewCount(result.total)} de {hotel.name}
            </p>
            <ul className="flex flex-col gap-3">
                {result.items.map((review) => (
                    <li key={review.id}>
                        <ReviewCard
                            review={review}
                            hotelName={hotel.name}
                            badges={<ManagerReviewBadges review={review} />}
                        >
                            <ManagerReviewActions review={review} />
                        </ReviewCard>
                    </li>
                ))}
            </ul>
            <Pagination
                page={result.page}
                pageSize={result.pageSize}
                total={result.total}
                buildHref={(page) =>
                    buildManagerReviewsHref({ hotelId: hotel.id }, page)
                }
            />
        </div>
    );
}
