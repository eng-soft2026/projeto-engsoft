"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { StarRatingInput } from "../../../components/ui/star-rating.jsx";
import { Textarea } from "../../../components/ui/textarea.jsx";
import { REVIEW_COMMENT_MAX_LENGTH } from "../../../constants/review.js";
import { useApiForm } from "../../../hooks/use-api-form.js";
import { apiFetch } from "../../../lib/api-client.js";
import { createReviewSchema } from "../../../schemas/review-schemas.js";
import {
    REVIEW_CRITERION_KEYS,
    REVIEW_CRITERION_LABELS,
} from "../review-labels.js";
import { reviewMediaUploader as defaultUploader } from "../review-media-upload.js";
import { ReviewMediaPicker } from "./review-media-picker.jsx";

const reviewFormSchema = createReviewSchema.omit({ reservationRoomId: true });

const UNSET_SCORE = 0;

const DEFAULT_VALUES = Object.freeze({
    overallScore: UNSET_SCORE,
    scores: Object.fromEntries(
        REVIEW_CRITERION_KEYS.map((key) => [key, UNSET_SCORE]),
    ),
    comment: "",
});

export function ReviewForm({
    reservationRoomId,
    mediaLimits,
    onCancel,
    uploader = defaultUploader,
    readDuration,
}) {
    const router = useRouter();
    const [mediaItems, setMediaItems] = useState([]);
    const { form, onSubmit, formError, isSubmitting } = useApiForm({
        schema: reviewFormSchema,
        defaultValues: DEFAULT_VALUES,
        submit: (values) =>
            apiFetch("/api/reviews", {
                method: "POST",
                body: { reservationRoomId, ...values },
            }),
        onSuccess: async ({ review }) => {
            const failures = await uploader.attachToReview(
                review.id,
                mediaItems,
            );
            for (const failure of failures) {
                toast.error(`${failure.fileName}: ${failure.message}`);
            }
            toast.success("Avaliação enviada. Obrigado!");
            router.refresh();
        },
    });
    const { errors } = form.formState;
    const overallScore = form.watch("overallScore");
    const scores = form.watch("scores");

    function setScore(field, value) {
        form.setValue(field, value, { shouldValidate: true });
    }

    return (
        <form
            noValidate
            onSubmit={onSubmit}
            aria-label="Avaliar estadia"
            className="flex flex-col gap-4"
        >
            <FormError message={formError} />
            <StarRatingInput
                label="Avaliação geral"
                value={overallScore}
                onChange={(value) => setScore("overallScore", value)}
                error={errors.overallScore?.message}
                isDisabled={isSubmitting}
                isRequired
            />
            <div className="grid gap-4 sm:grid-cols-2">
                {REVIEW_CRITERION_KEYS.map((key) => (
                    <StarRatingInput
                        key={key}
                        label={REVIEW_CRITERION_LABELS[key]}
                        value={scores[key]}
                        onChange={(value) => setScore(`scores.${key}`, value)}
                        error={errors.scores?.[key]?.message}
                        isDisabled={isSubmitting}
                        isRequired
                    />
                ))}
            </div>
            <FormField
                label="Comentário"
                error={errors.comment?.message}
                hint={`Até ${REVIEW_COMMENT_MAX_LENGTH} caracteres.`}
                isRequired
            >
                <Textarea
                    maxLength={REVIEW_COMMENT_MAX_LENGTH}
                    disabled={isSubmitting}
                    {...form.register("comment")}
                />
            </FormField>
            <ReviewMediaPicker
                items={mediaItems}
                onChange={setMediaItems}
                limits={mediaLimits}
                isDisabled={isSubmitting}
                readDuration={readDuration}
            />
            <p className="text-muted-foreground text-xs">
                Depois de enviada, a avaliação não pode ser editada. Você poderá
                adicionar comentários na página do hotel.
            </p>
            <div className="flex flex-wrap gap-2">
                <Button type="submit" isLoading={isSubmitting}>
                    Enviar avaliação
                </Button>
                {onCancel && (
                    <Button
                        variant="secondary"
                        disabled={isSubmitting}
                        onClick={onCancel}
                    >
                        Cancelar
                    </Button>
                )}
            </div>
        </form>
    );
}
