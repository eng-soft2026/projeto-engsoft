import { ServerCrash } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { buildAdminJobsHref } from "../admin-job-filters.js";
import {
    formatJobDateTime,
    getJobStatusLabel,
    getJobStatusTone,
    isJobRequeueable,
} from "../admin-job-labels.js";
import { AdminJobRequeueButton } from "./admin-job-requeue-button.jsx";

function hasData(value) {
    return value !== null && value !== undefined;
}

function JobDate({ label, value }) {
    if (!value) {
        return null;
    }

    return (
        <span>
            {label}{" "}
            <time dateTime={new Date(value).toISOString()}>
                {formatJobDateTime(value)}
            </time>
        </span>
    );
}

function JobPayloadDetails({ payload }) {
    if (!hasData(payload)) {
        return null;
    }

    return (
        <details className="text-sm">
            <summary className="text-primary cursor-pointer">Payload</summary>
            <pre className="rounded-control bg-muted text-foreground mt-2 overflow-x-auto p-2 text-xs">
                {JSON.stringify(payload, null, 2)}
            </pre>
        </details>
    );
}

function AdminJobItem({ job }) {
    return (
        <li className="rounded-card border-border bg-surface flex flex-col gap-2 border p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-1">
                    <p className="text-foreground font-medium">{job.type}</p>
                    <p className="text-muted-foreground text-xs break-all">
                        ID do job: {job.id}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge tone={getJobStatusTone(job.status)}>
                            {getJobStatusLabel(job.status)}
                        </Badge>
                        <span className="text-muted-foreground">
                            Tentativas: {job.attempts}
                        </span>
                    </div>
                    <p className="text-muted-foreground flex flex-wrap gap-x-3 text-xs">
                        <JobDate label="Criado em" value={job.createdAt} />
                        <JobDate
                            label="Última execução em"
                            value={job.executedAt}
                        />
                        <JobDate
                            label="Próxima tentativa em"
                            value={job.scheduledAt}
                        />
                    </p>
                    {job.referenceType && (
                        <p className="text-muted-foreground text-xs break-all">
                            Referência: {job.referenceType} {job.referenceId}
                        </p>
                    )}
                    {job.correlationId && (
                        <p className="text-muted-foreground text-xs break-all">
                            Correlação: {job.correlationId}
                        </p>
                    )}
                </div>
                {isJobRequeueable(job) && <AdminJobRequeueButton job={job} />}
            </div>
            <div className="flex flex-col gap-1">
                <p className="text-muted-foreground text-xs font-medium">
                    Último erro
                </p>
                <pre className="rounded-control bg-muted text-foreground overflow-x-auto p-2 text-xs whitespace-pre-wrap">
                    {job.lastError || "—"}
                </pre>
            </div>
            <JobPayloadDetails payload={job.payload} />
        </li>
    );
}

export function AdminJobList({ items, filters, page, pageSize, total }) {
    if (total === 0) {
        return (
            <EmptyState
                icon={ServerCrash}
                title="Nenhum job com erro encontrado"
                description="Ajuste ou limpe os filtros para ver outros jobs."
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-3">
                {items.map((job) => (
                    <AdminJobItem key={job.id} job={job} />
                ))}
            </ul>
            <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                buildHref={(nextPage) => buildAdminJobsHref(filters, nextPage)}
            />
        </div>
    );
}
