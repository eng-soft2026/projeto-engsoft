import Link from "next/link";
import { Flag } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { REVIEW_REPORT_STATUSES } from "../../../constants/review.js";
import { BUSINESS_TIME_ZONE } from "../../../constants/time-zone.js";
import {
    buildAdminReviewReportsHref,
    getReviewReportStatusLabel,
    getReviewReportStatusTone,
} from "../admin-review-report-filters.js";
import { AdminReviewReportActionButtons } from "./admin-review-report-action-buttons.jsx";

const DATE_FORMAT = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeZone: BUSINESS_TIME_ZONE,
});

const LINK_CLASS =
    "text-primary text-sm font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function FormattedDate({ value }) {
    const date = new Date(value);
    return (
        <time dateTime={date.toISOString()}>{DATE_FORMAT.format(date)}</time>
    );
}

function ReportedReview({ review }) {
    return (
        <section
            aria-label="Avaliação denunciada"
            className="rounded-control bg-muted flex flex-col gap-2 p-3"
        >
            <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-foreground font-medium">
                    Nota {review.overallScore}/5
                </span>
                {review.isHidden && <Badge tone="danger">Oculta</Badge>}
                <span className="text-muted-foreground">
                    Publicada em <FormattedDate value={review.createdAt} />
                </span>
            </div>
            <p className="text-foreground text-sm whitespace-pre-line">
                {review.comment || "Sem comentário."}
            </p>
            <Link href={`/hotels/${review.hotel.id}`} className={LINK_CLASS}>
                Ver página pública do hotel
            </Link>
        </section>
    );
}

function AdminReviewReportItem({ report }) {
    const isPending = report.status === REVIEW_REPORT_STATUSES.PENDING;

    return (
        <li className="rounded-card border-border bg-surface flex flex-col gap-3 border p-4">
            <div className="flex flex-col gap-1">
                <p className="text-foreground font-medium">
                    {report.review.hotel.name}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge tone={getReviewReportStatusTone(report.status)}>
                        {getReviewReportStatusLabel(report.status)}
                    </Badge>
                    <span className="text-muted-foreground">
                        Denunciada por {report.reportedBy.name} em{" "}
                        <FormattedDate value={report.createdAt} />
                    </span>
                    {report.reviewedAt && (
                        <span className="text-muted-foreground">
                            Decidida em{" "}
                            <FormattedDate value={report.reviewedAt} />
                        </span>
                    )}
                </div>
            </div>
            <div className="flex flex-col gap-1">
                <p className="text-muted-foreground text-xs font-medium">
                    Motivo da denúncia
                </p>
                <p className="text-foreground text-sm whitespace-pre-line">
                    {report.reason}
                </p>
            </div>
            <ReportedReview review={report.review} />
            {isPending && <AdminReviewReportActionButtons report={report} />}
        </li>
    );
}

export function AdminReviewReportList({
    items,
    status,
    page,
    pageSize,
    total,
}) {
    if (total === 0) {
        return (
            <EmptyState
                icon={Flag}
                title="Nenhuma denúncia encontrada"
                description="Não há denúncias com este status."
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-3">
                {items.map((report) => (
                    <AdminReviewReportItem key={report.id} report={report} />
                ))}
            </ul>
            <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                buildHref={(nextPage) =>
                    buildAdminReviewReportsHref(status, nextPage)
                }
            />
        </div>
    );
}
