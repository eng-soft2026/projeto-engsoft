import Link from "next/link";
import { CreditCard } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { buildAdminReservationHref } from "../../reservations/admin-reservation-filters.js";
import { formatDateTime } from "../../reservations/reservation-labels.js";
import { formatPrice } from "../../room-types/room-type-labels.js";
import {
    buildAdminPaymentsHref,
    formatInstallments,
    getPaymentMethodLabel,
    getPaymentStatusLabel,
    getPaymentStatusTone,
} from "../admin-payment-filters.js";

const LINK_CLASS =
    "text-foreground hover:text-primary focus-visible:ring-ring rounded-control font-medium focus-visible:ring-2 focus-visible:outline-none";

function formatRefundCount(refundCount) {
    if (refundCount === 0) {
        return null;
    }
    return refundCount === 1 ? "1 reembolso" : `${refundCount} reembolsos`;
}

function AdminPaymentItem({ payment }) {
    const refundCount = formatRefundCount(payment.refundCount);
    return (
        <li className="rounded-card border-border bg-surface flex flex-col gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
                <Link
                    href={buildAdminReservationHref(payment.reservation.id)}
                    className={LINK_CLASS}
                >
                    Reserva {payment.reservation.code}
                </Link>
                <p className="text-muted-foreground text-sm">
                    {getPaymentMethodLabel(payment.method)} ·{" "}
                    {formatInstallments(payment.installments)} · criado em{" "}
                    {formatDateTime(payment.createdAt)}
                    {refundCount && ` · ${refundCount}`}
                </p>
            </div>
            <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                <Badge tone={getPaymentStatusTone(payment.status)}>
                    {getPaymentStatusLabel(payment.status)}
                </Badge>
                <span className="text-foreground text-sm font-semibold">
                    {formatPrice(payment.amount)}
                </span>
            </div>
        </li>
    );
}

export function AdminPaymentList({ items, status, page, pageSize, total }) {
    if (total === 0) {
        return (
            <EmptyState
                icon={CreditCard}
                title="Nenhum pagamento encontrado"
                description="Não há pagamentos com este status."
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-3">
                {items.map((payment) => (
                    <AdminPaymentItem key={payment.id} payment={payment} />
                ))}
            </ul>
            <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                buildHref={(target) => buildAdminPaymentsHref(status, target)}
            />
        </div>
    );
}
