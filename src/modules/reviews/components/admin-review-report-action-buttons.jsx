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
    ADMIN_REVIEW_REPORT_ACTIONS,
    ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH,
    buildAdminReviewReportActionRequest,
    validateAdminReviewReportReason,
} from "../admin-review-report-actions.js";

function AdminReviewReportActionDialog({ report, reportAction, onClose }) {
    const router = useRouter();
    const [reason, setReason] = useState("");
    const [errorMessage, setErrorMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const validationError = validateAdminReviewReportReason(reason);

    async function confirmAction() {
        if (validationError) {
            setErrorMessage(validationError);
            return;
        }

        const { path, options } = buildAdminReviewReportActionRequest(
            report.id,
            reportAction,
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

        toast.success(reportAction.successMessage);
        setIsSubmitting(false);
        onClose();
        router.refresh();
    }

    return (
        <ConfirmDialog
            isOpen
            title={reportAction.title}
            description={`Avaliação de ${report.review.hotel.name}. ${reportAction.description}`}
            confirmLabel={reportAction.confirmLabel}
            variant={reportAction.variant === "danger" ? "danger" : "primary"}
            isConfirming={isSubmitting}
            isConfirmDisabled={Boolean(validationError)}
            onConfirm={confirmAction}
            onCancel={onClose}
        >
            <FormError message={errorMessage} />
            <FormField
                label="Motivo"
                hint={`Obrigatório, até ${ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH} caracteres. Fica registrado na auditoria.`}
                isRequired
            >
                <Textarea
                    value={reason}
                    maxLength={ADMIN_REVIEW_REPORT_REASON_MAX_LENGTH}
                    onChange={(event) => setReason(event.target.value)}
                />
            </FormField>
        </ConfirmDialog>
    );
}

export function AdminReviewReportActionButtons({ report }) {
    const [reportAction, setReportAction] = useState(null);

    return (
        <>
            <div className="flex flex-wrap gap-2">
                {Object.values(ADMIN_REVIEW_REPORT_ACTIONS).map((action) => (
                    <Button
                        key={action.path}
                        variant={action.variant}
                        size="sm"
                        onClick={() => setReportAction(action)}
                    >
                        {action.label}
                    </Button>
                ))}
            </div>
            {reportAction && (
                <AdminReviewReportActionDialog
                    report={report}
                    reportAction={reportAction}
                    onClose={() => setReportAction(null)}
                />
            )}
        </>
    );
}
