"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { apiFetch } from "../../../lib/api-client.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import {
    HOTEL_REVIEWS_SECTION_ID,
    REVIEW_CRITERION_KEYS,
    REVIEW_CRITERION_LABELS,
    REVIEW_SCORE_SCALE,
    buildHotelReviewsApiPath,
    formatRatingValue,
    formatReviewCount,
    formatReviewDate,
    formatShowAllReviewsLabel,
    formatStayMonth,
    readAuthorInitial,
} from "../review-labels.js";
import { ReviewCommentForm } from "./review-comment-form.jsx";
import { ReviewMediaList } from "./review-media-list.jsx";

const FULL_PERCENT = 100;

function toBarWidth(value) {
    return `${(value / REVIEW_SCORE_SCALE) * FULL_PERCENT}%`;
}

function CriterionRow({ label, value }) {
    return (
        <li className="grid grid-cols-[8rem_1fr_2rem] items-center gap-3 text-sm">
            <span className="text-foreground">{label}</span>
            <span
                aria-hidden="true"
                className="bg-muted h-2 overflow-hidden rounded-full"
            >
                {value !== null && (
                    <span
                        className="bg-primary block h-full rounded-full"
                        style={{ width: toBarWidth(value) }}
                    />
                )}
            </span>
            <span className="text-foreground text-right">
                {value === null ? "–" : formatRatingValue(value)}
            </span>
        </li>
    );
}

export function ReviewSummary({ summary }) {
    if (!summary.count) {
        return null;
    }

    return (
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
            <div className="flex flex-col">
                <p className="text-foreground text-5xl font-bold">
                    {formatRatingValue(summary.average)}
                </p>
                <p className="text-muted-foreground text-sm">
                    de {REVIEW_SCORE_SCALE} · {formatReviewCount(summary.count)}
                </p>
            </div>
            <ul
                aria-label="Notas por critério"
                className="flex flex-1 flex-col gap-2"
            >
                {REVIEW_CRITERION_KEYS.map((key) => (
                    <CriterionRow
                        key={key}
                        label={REVIEW_CRITERION_LABELS[key]}
                        value={summary.criteria[key]}
                    />
                ))}
            </ul>
        </div>
    );
}

function ScoreBadge({ value }) {
    return (
        <span
            role="img"
            aria-label={`Nota ${value} de ${REVIEW_SCORE_SCALE}`}
            className="text-foreground inline-flex items-center gap-1.5 text-sm"
        >
            <Star
                aria-hidden="true"
                className="fill-warning text-warning size-5"
            />
            <span aria-hidden="true">{value}</span>
        </span>
    );
}

function ManagerReply({ reply, hotelName }) {
    if (!reply) {
        return null;
    }

    return (
        <div className="rounded-control bg-muted flex flex-col gap-1 p-3">
            <p className="text-foreground text-sm font-semibold">
                Resposta de {hotelName}
            </p>
            <p className="text-muted-foreground text-sm whitespace-pre-line">
                {reply.content}
            </p>
        </div>
    );
}

function AuthorComments({ comments, authorName }) {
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
                        Comentário de {authorName} ·{" "}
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

export function HotelReviewItem({
    review,
    hotelName,
    mediaLimits,
    onCommentPosted,
}) {
    return (
        <li>
            <article
                aria-label={`Avaliação de ${review.authorName}`}
                className="rounded-card border-border bg-surface flex flex-col gap-3 border p-4"
            >
                <header className="flex items-start gap-3">
                    <span
                        aria-hidden="true"
                        className="bg-primary-soft text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
                    >
                        {readAuthorInitial(review.authorName)}
                    </span>
                    <div className="flex flex-1 flex-col">
                        <p className="text-foreground font-semibold">
                            {review.authorName}
                        </p>
                        <p className="text-muted-foreground text-xs">
                            {formatStayMonth(review.stayCheckOut)}
                        </p>
                    </div>
                    <ScoreBadge value={review.overallScore} />
                </header>
                <p className="text-foreground text-sm whitespace-pre-line">
                    {review.comment}
                </p>
                <ReviewMediaList
                    media={review.media}
                    ownerLabel="da avaliação"
                />
                <ManagerReply reply={review.reply} hotelName={hotelName} />
                <AuthorComments
                    comments={review.authorComments}
                    authorName={review.authorName}
                />
                {review.isOwn && (
                    <ReviewCommentForm
                        reviewId={review.id}
                        mediaLimits={mediaLimits}
                        onPosted={(comment) =>
                            onCommentPosted(review.id, comment)
                        }
                    />
                )}
            </article>
        </li>
    );
}

function toAuthorComment(comment) {
    return {
        id: comment.id,
        content: comment.content,
        createdAt: comment.createdAt,
        media: comment.media ?? [],
    };
}

export function HotelReviewList({
    hotelId,
    hotelName,
    initialReviews,
    mediaLimits,
    fetchApi = apiFetch,
}) {
    const [items, setItems] = useState(initialReviews.items);
    const [page, setPage] = useState(initialReviews.page);
    const [isLoading, setIsLoading] = useState(false);
    const [loadError, setLoadError] = useState(null);
    const { total, summary } = initialReviews;
    const hasMore = items.length < total;

    async function loadMore() {
        setIsLoading(true);
        setLoadError(null);
        try {
            const next = await fetchApi(
                buildHotelReviewsApiPath(hotelId, page + 1),
            );
            const knownIds = new Set(items.map(({ id }) => id));
            setItems([
                ...items,
                ...next.items.filter(({ id }) => !knownIds.has(id)),
            ]);
            setPage(next.page);
        } catch (error) {
            setLoadError(resolveErrorMessage(error));
        } finally {
            setIsLoading(false);
        }
    }

    function addAuthorComment(reviewId, comment) {
        setItems((current) =>
            current.map((review) =>
                review.id === reviewId
                    ? {
                          ...review,
                          authorComments: [
                              ...review.authorComments,
                              toAuthorComment(comment),
                          ],
                      }
                    : review,
            ),
        );
    }

    return (
        <section
            id={HOTEL_REVIEWS_SECTION_ID}
            aria-labelledby={`${HOTEL_REVIEWS_SECTION_ID}-title`}
            className="flex scroll-mt-6 flex-col gap-3"
        >
            <h2
                id={`${HOTEL_REVIEWS_SECTION_ID}-title`}
                className="text-foreground text-xl font-semibold"
            >
                Avaliações de hóspedes
            </h2>
            {items.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                    Este hotel ainda não tem avaliações.
                </p>
            ) : (
                <>
                    <ReviewSummary summary={summary} />
                    <ul className="flex flex-col gap-3">
                        {items.map((review) => (
                            <HotelReviewItem
                                key={review.id}
                                review={review}
                                hotelName={hotelName}
                                mediaLimits={mediaLimits}
                                onCommentPosted={addAuthorComment}
                            />
                        ))}
                    </ul>
                </>
            )}
            <FormError message={loadError} />
            {hasMore && (
                <Button
                    variant="secondary"
                    className="w-fit"
                    isLoading={isLoading}
                    onClick={loadMore}
                >
                    {page === initialReviews.page
                        ? formatShowAllReviewsLabel(total)
                        : "Ver mais avaliações"}
                </Button>
            )}
        </section>
    );
}
