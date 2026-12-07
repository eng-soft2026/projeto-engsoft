import Link from "next/link";
import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { ADMIN_AUDIT_PATH } from "../admin-audit-filters.js";
import {
    AUDIT_ACTION_OPTIONS,
    AUDIT_ENTITY_OPTIONS,
    AUDIT_RESULT_OPTIONS,
} from "../audit-labels.js";

const CLEAR_LINK_CLASS =
    "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function AdminAuditFilterForm({ filters = {} }) {
    return (
        <form
            method="get"
            action={ADMIN_AUDIT_PATH}
            aria-label="Filtrar registros de auditoria"
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4"
        >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <FormField label="ID do ator">
                    <Input
                        id="audit-filter-actor"
                        name="actor"
                        defaultValue={filters.actor ?? ""}
                    />
                </FormField>
                <FormField label="Ação">
                    <Select
                        id="audit-filter-action"
                        name="action"
                        placeholder="Todas"
                        options={AUDIT_ACTION_OPTIONS}
                        defaultValue={filters.action ?? ""}
                    />
                </FormField>
                <FormField label="Entidade">
                    <Select
                        id="audit-filter-entity"
                        name="entity"
                        placeholder="Todas"
                        options={AUDIT_ENTITY_OPTIONS}
                        defaultValue={filters.entity ?? ""}
                    />
                </FormField>
                <FormField label="ID da entidade">
                    <Input
                        id="audit-filter-entity-id"
                        name="entityId"
                        defaultValue={filters.entityId ?? ""}
                    />
                </FormField>
                <FormField label="Resultado">
                    <Select
                        id="audit-filter-result"
                        name="result"
                        placeholder="Todos"
                        options={AUDIT_RESULT_OPTIONS}
                        defaultValue={filters.result ?? ""}
                    />
                </FormField>
                <FormField label="ID da requisição">
                    <Input
                        id="audit-filter-request-id"
                        name="requestId"
                        defaultValue={filters.requestId ?? ""}
                    />
                </FormField>
                <FormField label="De">
                    <Input
                        id="audit-filter-from"
                        type="date"
                        name="from"
                        defaultValue={filters.from ?? ""}
                    />
                </FormField>
                <FormField label="Até">
                    <Input
                        id="audit-filter-to"
                        type="date"
                        name="to"
                        defaultValue={filters.to ?? ""}
                    />
                </FormField>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button type="submit">Filtrar</Button>
                <Link href={ADMIN_AUDIT_PATH} className={CLEAR_LINK_CLASS}>
                    Limpar filtros
                </Link>
            </div>
        </form>
    );
}
