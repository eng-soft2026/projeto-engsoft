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
    ADMIN_JOB_FORBIDDEN_MESSAGE,
    ADMIN_JOB_REASON_MAX_LENGTH,
    buildAdminJobRequeueRequest,
    isForbiddenError,
    validateAdminJobReason,
} from "../admin-job-actions.js";

function AdminJobRequeueDialog({ job, onClose }) {
    const router = useRouter();
    const [reason, setReason] = useState("");
    const [errorMessage, setErrorMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const validationError = validateAdminJobReason(reason);

    async function confirmRequeue() {
        if (validationError) {
            setErrorMessage(validationError);
            return;
        }

        const { path, options } = buildAdminJobRequeueRequest(job.id, reason);
        setIsSubmitting(true);
        setErrorMessage(null);
        try {
            await apiFetch(path, options);
        } catch (error) {
            setIsSubmitting(false);
            if (isForbiddenError(error)) {
                setErrorMessage(ADMIN_JOB_FORBIDDEN_MESSAGE);
                router.refresh();
                return;
            }
            setErrorMessage(resolveErrorMessage(error));
            return;
        }

        toast.success("Job reenfileirado.");
        setIsSubmitting(false);
        onClose();
        router.refresh();
    }

    return (
        <ConfirmDialog
            isOpen
            title="Reenfileirar o job?"
            description={`${job.type} (${job.id}). O job volta para a fila com o mesmo payload e um novo ciclo de tentativas. O motivo vai para o log de auditoria.`}
            confirmLabel="Reenfileirar job"
            variant="primary"
            isConfirming={isSubmitting}
            isConfirmDisabled={Boolean(validationError)}
            onConfirm={confirmRequeue}
            onCancel={onClose}
        >
            <FormError message={errorMessage} />
            <FormField
                label="Motivo"
                hint={`Obrigatório, até ${ADMIN_JOB_REASON_MAX_LENGTH} caracteres. Fica registrado na auditoria.`}
                isRequired
            >
                <Textarea
                    value={reason}
                    maxLength={ADMIN_JOB_REASON_MAX_LENGTH}
                    onChange={(event) => setReason(event.target.value)}
                />
            </FormField>
        </ConfirmDialog>
    );
}

export function AdminJobRequeueButton({ job }) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <>
            <Button variant="primary" size="sm" onClick={() => setIsOpen(true)}>
                Reenfileirar
            </Button>
            {isOpen && (
                <AdminJobRequeueDialog
                    job={job}
                    onClose={() => setIsOpen(false)}
                />
            )}
        </>
    );
}
