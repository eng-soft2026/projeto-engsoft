import Link from "next/link";
import { ScrollText } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { buildAdminAuditHref } from "../admin-audit-filters.js";
import {
    formatAuditDateTime,
    getAuditActionLabel,
    getAuditEntityLabel,
    getAuditResultLabel,
    getAuditResultTone,
} from "../audit-labels.js";

const ACTOR_LINK_CLASS =
    "text-foreground hover:text-primary focus-visible:ring-ring rounded-control font-medium focus-visible:ring-2 focus-visible:outline-none";

function hasData(value) {
    return value !== null && value !== undefined;
}

function AuditActor({ actor, filters }) {
    if (!actor) {
        return <span className="text-foreground font-medium">Sistema</span>;
    }

    return (
        <span>
            <Link
                href={buildAdminAuditHref({ ...filters, actor: actor.id })}
                className={ACTOR_LINK_CLASS}
            >
                {actor.name}
            </Link>{" "}
            <span className="text-muted-foreground">({actor.email})</span>
        </span>
    );
}

function AuditDataBlock({ label, data }) {
    return (
        <div className="flex flex-col gap-1">
            <p className="text-muted-foreground text-xs font-medium">{label}</p>
            <pre className="rounded-control bg-muted text-foreground overflow-x-auto p-2 text-xs">
                {hasData(data) ? JSON.stringify(data, null, 2) : "—"}
            </pre>
        </div>
    );
}

function AuditStateDetails({ beforeData, afterData }) {
    if (!hasData(beforeData) && !hasData(afterData)) {
        return null;
    }

    return (
        <details className="text-sm">
            <summary className="text-primary cursor-pointer">
                Estados anterior e posterior
            </summary>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
                <AuditDataBlock label="Anterior" data={beforeData} />
                <AuditDataBlock label="Posterior" data={afterData} />
            </div>
        </details>
    );
}

function AuditLogItem({ log, filters }) {
    return (
        <li className="rounded-card border-border bg-surface flex flex-col gap-2 border p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-col gap-1">
                    <p className="text-foreground font-medium">
                        {getAuditActionLabel(log.action)} ·{" "}
                        {getAuditEntityLabel(log.entityType)}
                    </p>
                    <p className="text-muted-foreground text-xs break-all">
                        ID da entidade: {log.entityId}
                    </p>
                    <p className="text-sm">
                        <AuditActor actor={log.actor} filters={filters} />
                    </p>
                    <p className="text-muted-foreground text-xs">
                        <time dateTime={new Date(log.createdAt).toISOString()}>
                            {formatAuditDateTime(log.createdAt)}
                        </time>
                        {log.requestId && <> · Requisição {log.requestId}</>}
                    </p>
                </div>
                <Badge tone={getAuditResultTone(log.result)}>
                    {getAuditResultLabel(log.result)}
                </Badge>
            </div>
            {log.reason && (
                <p className="text-foreground border-border border-l-2 pl-3 text-sm whitespace-pre-line">
                    {log.reason}
                </p>
            )}
            <AuditStateDetails
                beforeData={log.beforeData}
                afterData={log.afterData}
            />
        </li>
    );
}

export function AdminAuditLogList({ items, filters, page, pageSize, total }) {
    if (total === 0) {
        return (
            <EmptyState
                icon={ScrollText}
                title="Nenhum registro de auditoria encontrado"
                description="Ajuste ou limpe os filtros para ver outros registros."
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-3">
                {items.map((log) => (
                    <AuditLogItem key={log.id} log={log} filters={filters} />
                ))}
            </ul>
            <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                buildHref={(nextPage) => buildAdminAuditHref(filters, nextPage)}
            />
        </div>
    );
}
