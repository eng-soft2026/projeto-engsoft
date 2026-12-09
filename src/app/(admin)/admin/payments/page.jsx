import { USER_ROLES } from "../../../../constants/user-roles.js";
import { requirePageRole } from "../../../../modules/auth/guards.js";
import {
    ADMIN_PAYMENTS_PATH,
    PAYMENT_STATUS_OPTIONS,
    readAdminPaymentQuery,
} from "../../../../modules/payments/admin-payment-filters.js";
import { AdminPaymentList } from "../../../../modules/payments/components/admin-payment-list.jsx";
import { AdminStatusFilterForm } from "../../../../modules/payments/components/admin-status-filter-form.jsx";
import { adminPaymentService } from "../../../../services/admin-payment-service.js";

export const metadata = { title: "Pagamentos | Reserva de Hotéis" };

export default async function AdminPaymentsPage({ searchParams }) {
    const admin = await requirePageRole([USER_ROLES.ADMIN]);
    const { status, page, pageSize } = readAdminPaymentQuery(
        await searchParams,
    );
    const result = await adminPaymentService.listPayments(admin, {
        status,
        page,
        pageSize,
    });

    return (
        <>
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    Pagamentos
                </h1>
                <p className="text-muted-foreground text-sm">
                    Tentativas de pagamento de todas as reservas, das mais
                    recentes para as mais antigas. Somente leitura: o Stripe
                    confirma os pagamentos pelo webhook.
                </p>
            </header>
            <AdminStatusFilterForm
                action={ADMIN_PAYMENTS_PATH}
                label="Filtrar pagamentos"
                id="admin-payments-status"
                options={PAYMENT_STATUS_OPTIONS}
                status={status}
            />
            <AdminPaymentList
                items={result.items}
                status={status}
                page={page}
                pageSize={pageSize}
                total={result.total}
            />
        </>
    );
}
