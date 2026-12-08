import { Star } from "lucide-react";
import {
    REVIEW_SCORE_SCALE,
    formatReviewDate,
    formatStayMonth,
    readAuthorInitial,
} from "../review-labels.js";
import { ReviewMediaList } from "./review-media-list.jsx";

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

export function ReviewCard({ review, hotelName, badges, children }) {
    return (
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
            {badges}
            <p className="text-foreground text-sm whitespace-pre-line">
                {review.comment}
            </p>
            <ReviewMediaList media={review.media} ownerLabel="da avaliação" />
            <ManagerReply reply={review.reply} hotelName={hotelName} />
            <AuthorComments
                comments={review.authorComments}
                authorName={review.authorName}
            />
            {children}
        </article>
    );
}
