import { USER_ROLES } from "../../../../constants/user-roles.js";
import { readAdminAuditQuery } from "../../../../modules/audit/admin-audit-filters.js";
import { AdminAuditFilterForm } from "../../../../modules/audit/components/admin-audit-filter-form.jsx";
import { AdminAuditLogList } from "../../../../modules/audit/components/admin-audit-log-list.jsx";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import { adminAuditLogService } from "../../../../services/admin-audit-log-service.js";

export const metadata = { title: "Auditoria | Reserva de Hotéis" };

export default async function AdminAuditPage({ searchParams }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { filters, page, pageSize } = readAdminAuditQuery(await searchParams);
    const result = await adminAuditLogService.listAuditLogs(admin, {
        ...filters,
        page,
        pageSize,
    });

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Auditoria
                </h1>
                <p className="text-muted-foreground text-sm">
                    Histórico somente leitura das ações administrativas e
                    críticas. Os registros não podem ser editados nem excluídos.
                </p>
            </header>
            <AdminAuditFilterForm filters={filters} />
            <AdminAuditLogList
                items={result.items}
                filters={filters}
                page={page}
                pageSize={pageSize}
                total={result.total}
            />
        </>
    );
}
