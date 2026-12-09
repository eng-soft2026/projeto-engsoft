import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { readAdminJobsQuery } from "../../../../modules/jobs/admin-job-filters.js";
import { AdminJobFilterForm } from "../../../../modules/jobs/components/admin-job-filter-form.jsx";
import { AdminJobList } from "../../../../modules/jobs/components/admin-job-list.jsx";
import { adminJobService } from "../../../../services/admin-job-service.js";

export const metadata = { title: "Jobs com erro | Reserva de Hotéis" };

export default async function AdminJobsPage({ searchParams }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { filters, page, pageSize } = readAdminJobsQuery(await searchParams);
    const result = await adminJobService.listJobs(admin, {
        ...filters,
        page,
        pageSize,
    });

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Jobs com erro
                </h1>
                <p className="text-muted-foreground text-sm">
                    Jobs em segundo plano que falharam. Reenfileirar um job com
                    falha definitiva exige motivo e fica registrado na
                    auditoria.
                </p>
            </header>
            <AdminJobFilterForm filters={filters} />
            <AdminJobList
                items={result.items}
                filters={filters}
                page={page}
                pageSize={pageSize}
                total={result.total}
            />
        </>
    );
}
