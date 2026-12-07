import { Button } from "../../../components/ui/button.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Select } from "../../../components/ui/select.jsx";
import {
    ADMIN_REVIEW_REPORTS_PATH,
    REVIEW_REPORT_STATUS_OPTIONS,
} from "../admin-review-report-filters.js";

export function AdminReviewReportFilterForm({ status }) {
    return (
        <form
            method="get"
            action={ADMIN_REVIEW_REPORTS_PATH}
            aria-label="Filtrar denúncias"
            className="rounded-card border-border bg-surface flex flex-col gap-4 border p-4 sm:flex-row sm:items-end"
        >
            <FormField label="Status" className="sm:w-72">
                <Select
                    id="admin-review-report-filter-status"
                    name="status"
                    options={REVIEW_REPORT_STATUS_OPTIONS}
                    defaultValue={status}
                />
            </FormField>
            <Button type="submit">Filtrar</Button>
        </form>
    );
}
