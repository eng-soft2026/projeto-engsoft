import Link from "next/link";
import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { ADMIN_JOBS_PATH } from "../admin-job-filters.js";
import {
    ADMIN_JOB_STATUS_OPTIONS,
    ADMIN_JOB_TYPE_OPTIONS,
    DEFAULT_ADMIN_JOB_STATUS,
} from "../admin-job-labels.js";

const CLEAR_LINK_CLASS =
    "inline-flex h-10 items-center justify-center rounded-control border border-border bg-surface px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

export function AdminJobFilterForm({ filters = {} }) {
    return (
        <form
            method="get"
            action={ADMIN_JOBS_PATH}
            aria-label="Filtrar jobs com erro"
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4"
        >
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Situação">
                    <Select
                        id="admin-job-filter-status"
                        name="status"
                        options={ADMIN_JOB_STATUS_OPTIONS}
                        defaultValue={
                            filters.status ?? DEFAULT_ADMIN_JOB_STATUS
                        }
                    />
                </FormField>
                <FormField label="Tipo">
                    <Select
                        id="admin-job-filter-type"
                        name="type"
                        placeholder="Todos"
                        options={ADMIN_JOB_TYPE_OPTIONS}
                        defaultValue={filters.type ?? ""}
                    />
                </FormField>
            </div>
            <div className="flex flex-wrap gap-2">
                <Button type="submit">Filtrar</Button>
                <Link href={ADMIN_JOBS_PATH} className={CLEAR_LINK_CLASS}>
                    Limpar filtros
                </Link>
            </div>
        </form>
    );
}
