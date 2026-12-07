import { MessageSquareReply } from "lucide-react";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { StarRatingDisplay } from "../../../components/ui/star-rating.jsx";
import {
    HOTEL_REVIEWS_SECTION_ID,
    REVIEW_CRITERION_KEYS,
    REVIEW_CRITERION_LABELS,
    formatReviewCount,
    formatReviewDate,
} from "../review-labels.js";
import { ReviewCommentForm } from "./review-comment-form.jsx";
import { ReviewMediaList } from "./review-media-list.jsx";

function ReviewScores({ scores }) {
    return (
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {REVIEW_CRITERION_KEYS.map((key) => (
                <div key={key} className="flex items-center justify-between">
                    <dt className="text-muted-foreground">
                        {REVIEW_CRITERION_LABELS[key]}
                    </dt>
                    <dd>
                        <StarRatingDisplay value={scores[key]} />
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function ManagerReply({ reply }) {
    if (!reply) {
        return null;
    }

    return (
        <div className="rounded-control bg-muted flex flex-col gap-1 p-3">
            <p className="text-foreground flex items-center gap-2 text-sm font-medium">
                <MessageSquareReply aria-hidden="true" className="size-4" />
                Resposta do hotel
                <span className="text-muted-foreground font-normal">
                    · {formatReviewDate(reply.createdAt)}
                </span>
            </p>
            <p className="text-foreground text-sm whitespace-pre-line">
                {reply.content}
            </p>
        </div>
    );
}

function AuthorComments({ comments, authorFirstName }) {
    if (comments.length === 0) {
        return null;
    }

    return (
        <ul aria-label="Comentários do autor" className="flex flex-col gap-3">
            {comments.map((comment) => (
                <li
                    key={comment.id}
                    className="border-border flex flex-col gap-2 border-l-2 pl-3"
                >
                    <p className="text-muted-foreground text-xs">
                        Comentário de {authorFirstName} ·{" "}
                        {formatReviewDate(comment.createdAt)}
                    </p>
                    <p className="text-foreground text-sm whitespace-pre-line">
                        {comment.content}
                    </p>
                    <ReviewMediaList
                        media={comment.media}
                        ownerLabel="do comentário"
                    />
                </li>
            ))}
        </ul>
    );
}

export function HotelReviewItem({ review, mediaLimits }) {
    return (
        <li>
            <article
                aria-label={`Avaliação de ${review.authorFirstName}`}
                className="border-border flex flex-col gap-3 border-t pt-4"
            >
                <header className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-col">
                        <p className="text-foreground font-medium">
                            {review.authorFirstName}
                        </p>
                        <p className="text-muted-foreground text-xs">
                            {review.roomTypeName} ·{" "}
                            {formatReviewDate(review.createdAt)}
                        </p>
                    </div>
                    <StarRatingDisplay value={review.overallScore} />
                </header>
                <ReviewScores scores={review.scores} />
                <p className="text-foreground text-sm whitespace-pre-line">
                    {review.comment}
                </p>
                <ReviewMediaList
                    media={review.media}
                    ownerLabel="da avaliação"
                />
                <ManagerReply reply={review.reply} />
                <AuthorComments
                    comments={review.authorComments}
                    authorFirstName={review.authorFirstName}
                />
                {review.isOwn && (
                    <ReviewCommentForm
                        reviewId={review.id}
                        mediaLimits={mediaLimits}
                    />
                )}
            </article>
        </li>
    );
}

export function HotelReviewList({ reviews, mediaLimits, buildPageHref }) {
    return (
        <Card
            id={HOTEL_REVIEWS_SECTION_ID}
            className="flex scroll-mt-6 flex-col gap-4"
        >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <CardTitle>Avaliações</CardTitle>
                <p className="text-muted-foreground text-sm">
                    {formatReviewCount(reviews.total)}
                </p>
            </div>
            {reviews.items.length === 0 ? (
                <EmptyState title="Este hotel ainda não tem avaliações." />
            ) : (
                <ul className="flex flex-col gap-4">
                    {reviews.items.map((review) => (
                        <HotelReviewItem
                            key={review.id}
                            review={review}
                            mediaLimits={mediaLimits}
                        />
                    ))}
                </ul>
            )}
            <Pagination
                page={reviews.page}
                pageSize={reviews.pageSize}
                total={reviews.total}
                buildHref={buildPageHref}
            />
        </Card>
    );
}
