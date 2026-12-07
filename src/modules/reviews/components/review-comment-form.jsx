"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageSquarePlus } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Textarea } from "../../../components/ui/textarea.jsx";
import { REVIEW_COMMENT_MAX_LENGTH } from "../../../constants/review.js";
import { useApiForm } from "../../../hooks/use-api-form.js";
import { createReviewCommentSchema } from "../../../schemas/review-schemas.js";
import { reviewMediaUploader as defaultUploader } from "../review-media-upload.js";
import { ReviewMediaPicker } from "./review-media-picker.jsx";

const commentFormSchema = createReviewCommentSchema.pick({ content: true });

export function ReviewCommentForm({
    reviewId,
    mediaLimits,
    uploader = defaultUploader,
    readDuration,
}) {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [mediaItems, setMediaItems] = useState([]);
    const { form, onSubmit, formError, isSubmitting } = useApiForm({
        schema: commentFormSchema,
        defaultValues: { content: "" },
        submit: ({ content }) =>
            uploader.postComment(reviewId, content, mediaItems),
        successMessage: "Comentário publicado.",
        onSuccess: () => {
            form.reset();
            setMediaItems([]);
            setIsOpen(false);
            router.refresh();
        },
    });

    if (!isOpen) {
        return (
            <Button
                variant="secondary"
                size="sm"
                className="w-fit"
                onClick={() => setIsOpen(true)}
            >
                <MessageSquarePlus aria-hidden="true" className="size-4" />
                Adicionar comentário
            </Button>
        );
    }

    return (
        <form
            noValidate
            onSubmit={onSubmit}
            aria-label="Adicionar comentário à avaliação"
            className="flex flex-col gap-3"
        >
            <FormError message={formError} />
            <FormField
                label="Comentário"
                error={form.formState.errors.content?.message}
                hint="A avaliação original não muda; o comentário aparece abaixo dela."
                isRequired
            >
                <Textarea
                    maxLength={REVIEW_COMMENT_MAX_LENGTH}
                    disabled={isSubmitting}
                    {...form.register("content")}
                />
            </FormField>
            <ReviewMediaPicker
                items={mediaItems}
                onChange={setMediaItems}
                limits={mediaLimits}
                isDisabled={isSubmitting}
                readDuration={readDuration}
            />
            <div className="flex flex-wrap gap-2">
                <Button type="submit" isLoading={isSubmitting}>
                    Publicar comentário
                </Button>
                <Button
                    variant="secondary"
                    disabled={isSubmitting}
                    onClick={() => setIsOpen(false)}
                >
                    Cancelar
                </Button>
            </div>
        </form>
    );
}
