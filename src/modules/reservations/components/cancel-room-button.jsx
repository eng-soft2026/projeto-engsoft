"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button.jsx";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Textarea } from "../../../components/ui/textarea.jsx";
import { apiFetch } from "../../../lib/api-client.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import { formatPrice } from "../../room-types/room-type-labels.js";

const REASON_MAX_LENGTH = 1000;

export function describeRefundPreview(preview) {
    if (preview.isRefundable) {
        return `Você receberá o reembolso integral de ${formatPrice(preview.refundAmount)}.`;
    }
    if (!preview.isPaid) {
        return "Este quarto ainda não foi pago, então não há valor a reembolsar.";
    }
    return "Faltam menos de 24 horas para o check-in: este cancelamento não tem reembolso.";
}

function describeCancellationResult(cancellation) {
    if (cancellation.isRefundable && cancellation.refundAmount) {
        return `Quarto cancelado. Reembolso de ${formatPrice(cancellation.refundAmount)} solicitado.`;
    }
    return "Quarto cancelado.";
}

export function CancelRoomButton({
    reservationId,
    room,
    preview,
    description,
    isDisabled = false,
}) {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [reason, setReason] = useState("");
    const trimmedReason = reason.trim();
    const isReasonValid =
        trimmedReason.length > 0 && trimmedReason.length <= REASON_MAX_LENGTH;

    function closeDialog() {
        setIsOpen(false);
        setReason("");
    }

    async function cancelRoom() {
        setIsSaving(true);
        let data;
        try {
            data = await apiFetch(
                `/api/reservations/${reservationId}/cancel-room`,
                {
                    method: "POST",
                    body: { reservationRoomId: room.id, reason: trimmedReason },
                },
            );
        } catch (error) {
            toast.error(resolveErrorMessage(error));
            setIsSaving(false);
            closeDialog();
            router.refresh();
            return;
        }

        setIsSaving(false);
        closeDialog();
        toast.success(describeCancellationResult(data.cancellation));
        router.refresh();
    }

    return (
        <>
            <Button
                variant="secondary"
                size="sm"
                className="self-start"
                disabled={isDisabled}
                onClick={() => setIsOpen(true)}
            >
                Cancelar quarto
            </Button>
            <ConfirmDialog
                isOpen={isOpen}
                title={`Cancelar o quarto ${room.roomNumber}?`}
                description={description ?? describeRefundPreview(preview)}
                confirmLabel="Cancelar quarto"
                cancelLabel="Voltar"
                isConfirming={isSaving}
                isConfirmDisabled={!isReasonValid}
                onConfirm={cancelRoom}
                onCancel={closeDialog}
            >
                <FormField
                    label="Motivo do cancelamento"
                    hint={`Até ${REASON_MAX_LENGTH} caracteres.`}
                    isRequired
                >
                    <Textarea
                        value={reason}
                        maxLength={REASON_MAX_LENGTH}
                        onChange={(event) => setReason(event.target.value)}
                    />
                </FormField>
            </ConfirmDialog>
        </>
    );
}
