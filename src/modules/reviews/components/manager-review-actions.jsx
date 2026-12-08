"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Flag, MessageSquareReply } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge.jsx";
import { Button } from "../../../components/ui/button.jsx";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Textarea } from "../../../components/ui/textarea.jsx";
import {
    REVIEW_COMMENT_MAX_LENGTH,
    REVIEW_REPORT_REASON_MAX_LENGTH,
} from "../../../constants/review.js";
import { useApiForm } from "../../../hooks/use-api-form.js";
import { ApiError, apiFetch } from "../../../lib/api-client.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import { ERROR_CODES } from "../../../lib/errors.js";
import {
    createReviewReplySchema,
    createReviewReportSchema,
} from "../../../schemas/review-schemas.js";
import { getReportStatusBadge } from "../manager-review-labels.js";

function isApiErrorCode(error, code) {
    return error instanceof ApiError && error.code === code;
}

export function validateReportReason(reason) {
    const result = createReviewReportSchema.safeParse({ reason });
    return result.success ? null : result.error.issues[0].message;
}

function ReplyForm({ reviewId, onClose }) {
    const router = useRouter();
    const { form, onSubmit, formError, isSubmitting } = useApiForm({
        schema: createReviewReplySchema,
        defaultValues: { content: "" },
        submit: async ({ content }) => {
            try {
                return await apiFetch(`/api/reviews/${reviewId}/replies`, {
                    method: "POST",
                    body: { content },
                });
            } catch (error) {
                if (
                    isApiErrorCode(
                        error,
                        ERROR_CODES.REVIEW_REPLY_ALREADY_EXISTS,
                    )
                ) {
                    router.refresh();
                }
                throw error;
            }
        },
        successMessage: "Resposta publicada.",
        onSuccess: () => {
            onClose();
            router.refresh();
        },
    });

    return (
        <form
            noValidate
            onSubmit={onSubmit}
            aria-label="Responder avaliação"
            className="flex flex-col gap-3"
        >
            <FormError message={formError} />
            <FormField
                label="Resposta pública"
                error={form.formState.errors.content?.message}
                hint="Só texto. A avaliação aceita uma resposta do hotel, que não pode ser editada."
                isRequired
            >
                <Textarea
                    maxLength={REVIEW_COMMENT_MAX_LENGTH}
                    disabled={isSubmitting}
                    {...form.register("content")}
                />
            </FormField>
            <div className="flex flex-wrap gap-2">
                <Button type="submit" isLoading={isSubmitting}>
                    Publicar resposta
                </Button>
                <Button
                    variant="secondary"
                    disabled={isSubmitting}
                    onClick={onClose}
                >
                    Cancelar
                </Button>
            </div>
        </form>
    );
}

function ReportDialog({ review, onClose }) {
    const router = useRouter();
    const [reason, setReason] = useState("");
    const [errorMessage, setErrorMessage] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const validationError = validateReportReason(reason);

    async function confirmReport() {
        if (validationError) {
            setErrorMessage(validationError);
            return;
        }
        setIsSubmitting(true);
        setErrorMessage(null);
        try {
            await apiFetch(`/api/reviews/${review.id}/report`, {
                method: "POST",
                body: { reason },
            });
        } catch (error) {
            setErrorMessage(resolveErrorMessage(error));
            setIsSubmitting(false);
            if (
                isApiErrorCode(error, ERROR_CODES.REVIEW_REPORT_ALREADY_EXISTS)
            ) {
                router.refresh();
            }
            return;
        }
        toast.success("Denúncia enviada para análise.");
        setIsSubmitting(false);
        onClose();
        router.refresh();
    }

    return (
        <ConfirmDialog
            isOpen
            title="Denunciar avaliação"
            description={`Avaliação de ${review.authorName}. O administrador analisa a denúncia e decide se oculta a avaliação; o gestor não apaga avaliações.`}
            confirmLabel="Enviar denúncia"
            isConfirming={isSubmitting}
            isConfirmDisabled={Boolean(validationError)}
            onConfirm={confirmReport}
            onCancel={onClose}
        >
            <FormError message={errorMessage} />
            <FormField
                label="Motivo"
                hint={`Obrigatório, até ${REVIEW_REPORT_REASON_MAX_LENGTH} caracteres.`}
                isRequired
            >
                <Textarea
                    value={reason}
                    maxLength={REVIEW_REPORT_REASON_MAX_LENGTH}
                    onChange={(event) => setReason(event.target.value)}
                />
            </FormField>
        </ConfirmDialog>
    );
}

export function ManagerReviewBadges({ review }) {
    const reportBadge = review.myReport
        ? getReportStatusBadge(review.myReport.status)
        : null;
    if (!review.isHidden && !reportBadge) {
        return null;
    }

    return (
        <div className="flex flex-wrap gap-2">
            {review.isHidden && (
                <Badge tone="danger">Oculta na página do hotel</Badge>
            )}
            {reportBadge && (
                <Badge tone={reportBadge.tone}>{reportBadge.label}</Badge>
            )}
        </div>
    );
}

export function ManagerReviewActions({ review }) {
    const [isReplying, setIsReplying] = useState(false);
    const [isReporting, setIsReporting] = useState(false);
    const canReply = !review.reply;
    const canReport = !review.myReport;

    if (isReplying) {
        return (
            <ReplyForm
                reviewId={review.id}
                onClose={() => setIsReplying(false)}
            />
        );
    }
    if (!canReply && !canReport) {
        return null;
    }

    return (
        <div className="flex flex-wrap gap-2">
            {canReply && (
                <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsReplying(true)}
                >
                    <MessageSquareReply aria-hidden="true" className="size-4" />
                    Responder
                </Button>
            )}
            {canReport && (
                <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsReporting(true)}
                >
                    <Flag aria-hidden="true" className="size-4" />
                    Denunciar
                </Button>
            )}
            {isReporting && (
                <ReportDialog
                    review={review}
                    onClose={() => setIsReporting(false)}
                />
            )}
        </div>
    );
}
