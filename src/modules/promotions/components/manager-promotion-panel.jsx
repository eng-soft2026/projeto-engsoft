"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Tag } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge.jsx";
import { Button } from "../../../components/ui/button.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { PROMOTION_STATUSES } from "../../../constants/promotion.js";
import { apiFetch } from "../../../lib/api-client.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import { formatPrice } from "../../room-types/room-type-labels.js";
import {
    describePromotionTarget,
    formatDateRange,
    formatPromotionDiscount,
    formatPromotionUsage,
    getPromotionStatusBadge,
} from "../promotion-labels.js";
import { PromotionForm } from "./promotion-form.jsx";

function PromotionDetails({ promotion }) {
    return (
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            <div className="flex gap-1">
                <dt className="text-muted-foreground">Validade:</dt>
                <dd className="text-foreground">
                    {formatDateRange(promotion.validFrom, promotion.validUntil)}
                </dd>
            </div>
            <div className="flex gap-1">
                <dt className="text-muted-foreground">Hospedagem:</dt>
                <dd className="text-foreground">
                    {formatDateRange(promotion.stayFrom, promotion.stayUntil)}
                </dd>
            </div>
            <div className="flex gap-1">
                <dt className="text-muted-foreground">Mínimo de noites:</dt>
                <dd className="text-foreground">{promotion.minimumNights}</dd>
            </div>
            {promotion.minimumSubtotalAmount && (
                <div className="flex gap-1">
                    <dt className="text-muted-foreground">Subtotal mínimo:</dt>
                    <dd className="text-foreground">
                        {formatPrice(promotion.minimumSubtotalAmount)}
                    </dd>
                </div>
            )}
            <div className="flex gap-1">
                <dt className="text-muted-foreground">Usos:</dt>
                <dd className="text-foreground">
                    {formatPromotionUsage(promotion)}
                </dd>
            </div>
            <div className="flex gap-1 sm:col-span-2">
                <dt className="text-muted-foreground">Alvos:</dt>
                <dd className="text-foreground">
                    {promotion.targets.map(describePromotionTarget).join(", ")}
                </dd>
            </div>
        </dl>
    );
}

function ToggleActiveButton({ promotion }) {
    const router = useRouter();
    const [isSending, setIsSending] = useState(false);
    const action = promotion.isActive ? "deactivate" : "activate";

    async function toggle() {
        setIsSending(true);
        try {
            await apiFetch(
                `/api/manager/promotions/${promotion.id}/${action}`,
                { method: "POST" },
            );
        } catch (error) {
            toast.error(resolveErrorMessage(error));
            setIsSending(false);
            router.refresh();
            return;
        }
        toast.success(
            promotion.isActive ? "Promoção desativada." : "Promoção ativada.",
        );
        setIsSending(false);
        router.refresh();
    }

    return (
        <Button
            variant="secondary"
            size="sm"
            isLoading={isSending}
            aria-label={`${promotion.isActive ? "Desativar" : "Ativar"} ${promotion.name}`}
            onClick={toggle}
        >
            {promotion.isActive ? "Desativar" : "Ativar"}
        </Button>
    );
}

function PromotionItem({ promotion, today, targetGroups, canManage }) {
    const [isEditing, setIsEditing] = useState(false);
    const badge = getPromotionStatusBadge(promotion.status);
    const canActivate =
        canManage && promotion.status !== PROMOTION_STATUSES.EXPIRED;
    const canToggle = promotion.isActive || canActivate;

    if (isEditing) {
        return (
            <li>
                <Card as="article" className="flex flex-col gap-4">
                    <CardTitle as="h3">{`Editar ${promotion.name}`}</CardTitle>
                    <PromotionForm
                        promotion={promotion}
                        today={today}
                        targetGroups={targetGroups}
                        onDone={() => setIsEditing(false)}
                        onCancel={() => setIsEditing(false)}
                    />
                </Card>
            </li>
        );
    }

    return (
        <li>
            <Card as="article" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-col gap-1">
                        <CardTitle as="h3">{promotion.name}</CardTitle>
                        <p className="text-foreground text-sm font-medium">
                            {formatPromotionDiscount(promotion)}
                        </p>
                    </div>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                </div>
                <PromotionDetails promotion={promotion} />
                {(canManage || canToggle) && (
                    <div className="flex flex-wrap gap-2">
                        {canManage && (
                            <Button
                                variant="secondary"
                                size="sm"
                                aria-label={`Editar ${promotion.name}`}
                                onClick={() => setIsEditing(true)}
                            >
                                Editar
                            </Button>
                        )}
                        {canToggle && (
                            <ToggleActiveButton promotion={promotion} />
                        )}
                    </div>
                )}
            </Card>
        </li>
    );
}

export function ManagerPromotionPanel({
    promotions,
    today,
    targetGroups,
    canManage,
}) {
    const [isCreating, setIsCreating] = useState(false);

    return (
        <div className="flex flex-col gap-4">
            {canManage && !isCreating && (
                <div>
                    <Button onClick={() => setIsCreating(true)}>
                        <Plus aria-hidden="true" className="size-4" />
                        Nova promoção
                    </Button>
                </div>
            )}
            {isCreating && (
                <Card className="flex flex-col gap-4">
                    <CardTitle as="h2">Nova promoção</CardTitle>
                    <PromotionForm
                        today={today}
                        targetGroups={targetGroups}
                        onDone={() => setIsCreating(false)}
                        onCancel={() => setIsCreating(false)}
                    />
                </Card>
            )}
            {promotions.length === 0 ? (
                <EmptyState
                    icon={Tag}
                    title="Nenhuma promoção cadastrada"
                    description="As promoções deste hotel aparecem aqui. O desconto é aplicado automaticamente aos quartos elegíveis."
                />
            ) : (
                <ul className="flex flex-col gap-3">
                    {promotions.map((promotion) => (
                        <PromotionItem
                            key={promotion.id}
                            promotion={promotion}
                            today={today}
                            targetGroups={targetGroups}
                            canManage={canManage}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
