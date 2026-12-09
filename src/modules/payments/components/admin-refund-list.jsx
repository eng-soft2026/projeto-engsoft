import Link from "next/link";
import { Undo2 } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Pagination } from "../../../components/ui/pagination.jsx";
import { REFUND_STATUSES } from "../../../constants/payment.js";
import { buildAdminReservationHref } from "../../reservations/admin-reservation-filters.js";
import { formatDateTime } from "../../reservations/reservation-labels.js";
import { formatPrice } from "../../room-types/room-type-labels.js";
import {
    buildAdminRefundsHref,
    getPaymentMethodLabel,
    getRefundStatusLabel,
    getRefundStatusTone,
} from "../admin-payment-filters.js";

const LINK_CLASS =
    "text-foreground hover:text-primary focus-visible:ring-ring rounded-control font-medium focus-visible:ring-2 focus-visible:outline-none";

export const REFUND_FAILURE_HINT =
    "O Stripe recusou o reembolso ou as tentativas se esgotaram. O job fica em Jobs com erro.";

function AdminRefundItem({ refund }) {
    const isFailed = refund.status === REFUND_STATUSES.FAILED;
    return (
        <li className="rounded-card border-border bg-surface flex flex-col gap-3 border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
                <Link
                    href={buildAdminReservationHref(refund.reservation.id)}
                    className={LINK_CLASS}
                >
                    Reserva {refund.reservation.code}
                </Link>
                <p className="text-muted-foreground text-sm">
                    {refund.hotel.name} · {refund.unitName} · Quarto{" "}
                    {refund.roomNumber}
                </p>
                <p className="text-muted-foreground text-sm">
                    {getPaymentMethodLabel(refund.paymentMethod)} · solicitado
                    em {formatDateTime(refund.createdAt)} · atualizado em{" "}
                    {formatDateTime(refund.updatedAt)}
                </p>
                {isFailed && (
                    <p className="text-danger text-sm">{REFUND_FAILURE_HINT}</p>
                )}
            </div>
            <div className="flex items-center gap-3 sm:flex-col sm:items-end">
                <Badge tone={getRefundStatusTone(refund.status)}>
                    {getRefundStatusLabel(refund.status)}
                </Badge>
                <span className="text-foreground text-sm font-semibold">
                    {formatPrice(refund.amount)}
                </span>
            </div>
        </li>
    );
}

export function AdminRefundList({ items, status, page, pageSize, total }) {
    if (total === 0) {
        return (
            <EmptyState
                icon={Undo2}
                title="Nenhum reembolso encontrado"
                description="Não há reembolsos com este status."
            />
        );
    }

    return (
        <div className="flex flex-col gap-4">
            <ul className="flex flex-col gap-3">
                {items.map((refund) => (
                    <AdminRefundItem key={refund.id} refund={refund} />
                ))}
            </ul>
            <Pagination
                page={page}
                pageSize={pageSize}
                total={total}
                buildHref={(target) => buildAdminRefundsHref(status, target)}
            />
        </div>
    );
}
