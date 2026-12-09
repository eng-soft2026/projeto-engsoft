import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import {
    ADMIN_REFUNDS_PATH,
    readAdminRefundQuery,
    REFUND_STATUS_OPTIONS,
} from "../../../../modules/payments/admin-payment-filters.js";
import { AdminRefundList } from "../../../../modules/payments/components/admin-refund-list.jsx";
import { AdminStatusFilterForm } from "../../../../modules/payments/components/admin-status-filter-form.jsx";
import { adminPaymentService } from "../../../../services/admin-payment-service.js";

export const metadata = { title: "Reembolsos | Reserva de Hotéis" };

export default async function AdminRefundsPage({ searchParams }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { status, page, pageSize } = readAdminRefundQuery(await searchParams);
    const result = await adminPaymentService.listRefunds(admin, {
        status,
        page,
        pageSize,
    });

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Reembolsos
                </h1>
                <p className="text-muted-foreground text-sm">
                    Reembolsos gerados por cancelamentos e alterações, dos mais
                    recentes para os mais antigos. Filtre por &quot;Falhou&quot;
                    para ver os que não foram concluídos no Stripe.
                </p>
            </header>
            <AdminStatusFilterForm
                action={ADMIN_REFUNDS_PATH}
                label="Filtrar reembolsos"
                id="admin-refunds-status"
                options={REFUND_STATUS_OPTIONS}
                status={status}
            />
            <AdminRefundList
                items={result.items}
                status={status}
                page={page}
                pageSize={pageSize}
                total={result.total}
            />
        </>
    );
}
