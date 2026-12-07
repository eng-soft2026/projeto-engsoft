"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button.jsx";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Textarea } from "../../../components/ui/textarea.jsx";
import { apiFetch } from "../../../lib/api-client.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import {
    ADMIN_USER_REASON_MAX_LENGTH,
    SELF_DEACTIVATION_MESSAGE,
    buildAdminUserActionRequest,
    getAdminUserAction,
    isSelfDeactivation,
    validateAdminUserReason,
} from "../admin-user-actions.js";

function AdminUserActionDialog({ user, adminAction, onClose }) {
    const router = useRouter();
    const [reason, setReason] = useState("");
    const [errorMessage, setErrorMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const validationError = validateAdminUserReason(reason);

    async function confirmAction() {
        if (validationError) {
            setErrorMessage(validationError);
            return;
        }

        const { path, options } = buildAdminUserActionRequest(
            user.id,
            adminAction,
            reason,
        );
        setIsSubmitting(true);
        setErrorMessage(null);
        try {
            await apiFetch(path, options);
        } catch (error) {
            setErrorMessage(resolveErrorMessage(error));
            setIsSubmitting(false);
            return;
        }

        toast.success(adminAction.successMessage);
        setIsSubmitting(false);
        onClose();
        router.refresh();
    }

    return (
        <ConfirmDialog
            isOpen
            title={adminAction.title}
            description={`${user.name} (${user.email}). ${adminAction.description}`}
            confirmLabel={adminAction.confirmLabel}
            variant={adminAction.variant === "danger" ? "danger" : "primary"}
            isConfirming={isSubmitting}
            isConfirmDisabled={Boolean(validationError)}
            onConfirm={confirmAction}
            onCancel={onClose}
        >
            <FormError message={errorMessage} />
            <FormField
                label="Motivo"
                hint={`Obrigatório, até ${ADMIN_USER_REASON_MAX_LENGTH} caracteres. Fica registrado na auditoria.`}
                isRequired
            >
                <Textarea
                    value={reason}
                    maxLength={ADMIN_USER_REASON_MAX_LENGTH}
                    onChange={(event) => setReason(event.target.value)}
                />
            </FormField>
        </ConfirmDialog>
    );
}

export function AdminUserActionButton({ user, currentUserId }) {
    const [isOpen, setIsOpen] = useState(false);
    const adminAction = getAdminUserAction(user);

    if (isSelfDeactivation(user, currentUserId)) {
        return (
            <div className="flex flex-col items-start gap-1 sm:items-end">
                <Button variant={adminAction.variant} size="sm" disabled>
                    {adminAction.label}
                </Button>
                <p className="text-muted-foreground text-xs">
                    {SELF_DEACTIVATION_MESSAGE}
                </p>
            </div>
        );
    }

    return (
        <>
            <Button
                variant={adminAction.variant}
                size="sm"
                onClick={() => setIsOpen(true)}
            >
                {adminAction.label}
            </Button>
            {isOpen && (
                <AdminUserActionDialog
                    user={user}
                    adminAction={adminAction}
                    onClose={() => setIsOpen(false)}
                />
            )}
        </>
    );
}
