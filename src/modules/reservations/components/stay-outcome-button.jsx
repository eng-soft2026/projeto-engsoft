"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button.jsx";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog.jsx";
import { apiFetch } from "../../../lib/api-client.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";

export const STAY_OUTCOME_ACTIONS = Object.freeze({
    NO_SHOW: Object.freeze({
        path: "no-show",
        label: "Registrar no-show",
        title: "Registrar no-show desta reserva?",
        description:
            "Os quartos confirmados serão marcados como no-show. Esta ação não pode ser desfeita.",
        successMessage: "No-show registrado.",
    }),
    COMPLETE: Object.freeze({
        path: "complete",
        label: "Concluir estadia",
        title: "Concluir a estadia desta reserva?",
        description:
            "Os quartos confirmados serão marcados como concluídos. Esta ação não pode ser desfeita.",
        successMessage: "Estadia concluída.",
    }),
});

export function StayOutcomeButton({ reservationId, action, isDisabled }) {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    async function applyOutcome() {
        setIsSaving(true);
        try {
            await apiFetch(
                `/api/reservations/${reservationId}/${action.path}`,
                {
                    method: "POST",
                },
            );
        } catch (error) {
            toast.error(resolveErrorMessage(error));
            setIsSaving(false);
            setIsOpen(false);
            router.refresh();
            return;
        }

        setIsSaving(false);
        setIsOpen(false);
        toast.success(action.successMessage);
        router.refresh();
    }

    return (
        <>
            <Button
                variant="secondary"
                size="sm"
                disabled={isDisabled}
                onClick={() => setIsOpen(true)}
            >
                {action.label}
            </Button>
            <ConfirmDialog
                isOpen={isOpen}
                title={action.title}
                description={action.description}
                confirmLabel={action.label}
                cancelLabel="Voltar"
                isConfirming={isSaving}
                onConfirm={applyOutcome}
                onCancel={() => setIsOpen(false)}
            />
        </>
    );
}
