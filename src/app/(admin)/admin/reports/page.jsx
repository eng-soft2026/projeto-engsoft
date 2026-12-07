import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { readAdminReviewReportsQuery } from "../../../../modules/reviews/admin-review-report-filters.js";
import { AdminReviewReportFilterForm } from "../../../../modules/reviews/components/admin-review-report-filter-form.jsx";
import { AdminReviewReportList } from "../../../../modules/reviews/components/admin-review-report-list.jsx";
import { adminReviewReportService } from "../../../../services/admin-review-report-service.js";

export const metadata = { title: "Denúncias | Reserva de Hotéis" };

export default async function AdminReviewReportsPage({ searchParams }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { status, page, pageSize } = readAdminReviewReportsQuery(
        await searchParams,
    );
    const result = await adminReviewReportService.listReports(admin, {
        status,
        page,
        pageSize,
    });

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Denúncias
                </h1>
                <p className="text-muted-foreground text-sm">
                    Avaliações denunciadas por gestores de hotel. Ocultar ou
                    manter a avaliação exige motivo e fica registrado na
                    auditoria.
                </p>
            </header>
            <AdminReviewReportFilterForm status={status} />
            <AdminReviewReportList
                items={result.items}
                status={status}
                page={page}
                pageSize={pageSize}
                total={result.total}
            />
        </>
    );
}
