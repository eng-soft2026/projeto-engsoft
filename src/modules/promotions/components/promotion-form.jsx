"use client";

import { useRouter } from "next/navigation";
import { Button } from "../../../components/ui/button.jsx";
import { Checkbox } from "../../../components/ui/checkbox.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Select } from "../../../components/ui/select.jsx";
import {
    DISCOUNT_TYPES,
    MAX_PROMOTION_NAME_LENGTH,
} from "../../../constants/promotion.js";
import { useApiForm } from "../../../hooks/use-api-form.js";
import { apiFetch } from "../../../lib/api-client.js";
import {
    PROMOTION_FORM_DEFAULT_VALUES,
    buildPromotionChanges,
    createPromotionFormSchema,
    toCreatePromotionPayload,
    toPromotionFormValues,
    toTargetKey,
} from "../promotion-form.js";
import {
    DISCOUNT_TYPE_OPTIONS,
    PROMOTION_TARGET_TYPE_LABELS,
} from "../promotion-labels.js";

const DISCOUNT_HINTS = Object.freeze({
    [DISCOUNT_TYPES.PERCENTAGE]: "Entre 1% e 70% de cada diária.",
    [DISCOUNT_TYPES.FIXED_AMOUNT]:
        "A partir de R$ 1,00 por diária. A diária com desconto nunca fica abaixo de R$ 1,00.",
});

function TargetGroup({ group, selected, isDisabled, onToggle }) {
    if (group.options.length === 0) {
        return null;
    }
    return (
        <div className="flex flex-col gap-2">
            <p className="text-foreground text-sm font-medium">
                {PROMOTION_TARGET_TYPE_LABELS[group.type]}
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
                {group.options.map((option) => {
                    const key = toTargetKey({
                        type: group.type,
                        id: option.id,
                    });
                    return (
                        <Checkbox
                            key={key}
                            label={option.label}
                            checked={selected.includes(key)}
                            disabled={isDisabled}
                            onChange={() => onToggle(key)}
                        />
                    );
                })}
            </div>
        </div>
    );
}

function TargetsField({ targetGroups, selected, error, isDisabled, onToggle }) {
    return (
        <fieldset className="flex flex-col gap-3">
            <legend className="text-foreground text-sm font-medium">
                Alvos da promoção
                <span aria-hidden="true" className="text-danger ml-0.5">
                    *
                </span>
            </legend>
            <p className="text-muted-foreground text-xs">
                Um quarto recebe a promoção quando ele, a sua unidade, o seu
                tipo ou o hotel for alvo.
            </p>
            {targetGroups.map((group) => (
                <TargetGroup
                    key={group.type}
                    group={group}
                    selected={selected}
                    isDisabled={isDisabled}
                    onToggle={onToggle}
                />
            ))}
            {error && (
                <p role="alert" className="text-danger text-xs">
                    {error}
                </p>
            )}
        </fieldset>
    );
}

async function submitPromotion(promotion, values) {
    if (!promotion) {
        return apiFetch("/api/manager/promotions", {
            method: "POST",
            body: toCreatePromotionPayload(values),
        });
    }
    const changes = buildPromotionChanges(promotion, values);
    if (Object.keys(changes).length === 0) {
        return promotion;
    }
    return apiFetch(`/api/manager/promotions/${promotion.id}`, {
        method: "PATCH",
        body: changes,
    });
}

export function PromotionForm({
    promotion = null,
    today,
    targetGroups,
    onDone,
    onCancel,
}) {
    const router = useRouter();
    const isNew = !promotion;
    const { form, onSubmit, formError, isSubmitting } = useApiForm({
        schema: createPromotionFormSchema({
            today,
            originalValidUntil: promotion?.validUntil ?? null,
        }),
        defaultValues: isNew
            ? { ...PROMOTION_FORM_DEFAULT_VALUES, targets: [] }
            : toPromotionFormValues(promotion),
        submit: (values) => submitPromotion(promotion, values),
        successMessage: isNew ? "Promoção criada." : "Promoção atualizada.",
        onSuccess: () => {
            onDone?.();
            router.refresh();
        },
    });
    const { errors } = form.formState;
    const discountType = form.watch("discountType");
    const selectedTargets = form.watch("targets");

    function toggleTarget(key) {
        const next = selectedTargets.includes(key)
            ? selectedTargets.filter((item) => item !== key)
            : [...selectedTargets, key];
        form.setValue("targets", next, {
            shouldDirty: true,
            shouldValidate: form.formState.isSubmitted,
        });
    }

    return (
        <form
            noValidate
            onSubmit={onSubmit}
            aria-label={isNew ? "Nova promoção" : `Editar ${promotion.name}`}
            className="flex flex-col gap-4"
        >
            <FormError message={formError} />
            <FormField label="Nome" error={errors.name?.message} isRequired>
                <Input
                    maxLength={MAX_PROMOTION_NAME_LENGTH}
                    disabled={isSubmitting}
                    {...form.register("name")}
                />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                    label="Tipo de desconto"
                    error={errors.discountType?.message}
                    isRequired
                >
                    <Select
                        options={DISCOUNT_TYPE_OPTIONS}
                        disabled={isSubmitting}
                        {...form.register("discountType")}
                    />
                </FormField>
                <FormField
                    label="Valor do desconto"
                    hint={DISCOUNT_HINTS[discountType]}
                    error={errors.discountValue?.message}
                    isRequired
                >
                    <Input
                        inputMode="decimal"
                        disabled={isSubmitting}
                        {...form.register("discountValue")}
                    />
                </FormField>
                <FormField
                    label="Início da validade"
                    hint="Com início futuro, a promoção fica agendada."
                    error={errors.validFrom?.message}
                    isRequired
                >
                    <Input
                        type="date"
                        disabled={isSubmitting}
                        {...form.register("validFrom")}
                    />
                </FormField>
                <FormField
                    label="Fim da validade"
                    error={errors.validUntil?.message}
                    isRequired
                >
                    <Input
                        type="date"
                        disabled={isSubmitting}
                        {...form.register("validUntil")}
                    />
                </FormField>
                <FormField
                    label="Início da hospedagem"
                    hint="Todas as noites da estadia precisam estar no período de hospedagem."
                    error={errors.stayFrom?.message}
                    isRequired
                >
                    <Input
                        type="date"
                        disabled={isSubmitting}
                        {...form.register("stayFrom")}
                    />
                </FormField>
                <FormField
                    label="Fim da hospedagem"
                    error={errors.stayUntil?.message}
                    isRequired
                >
                    <Input
                        type="date"
                        disabled={isSubmitting}
                        {...form.register("stayUntil")}
                    />
                </FormField>
                <FormField
                    label="Mínimo de noites"
                    error={errors.minimumNights?.message}
                    isRequired
                >
                    <Input
                        type="number"
                        min={1}
                        disabled={isSubmitting}
                        {...form.register("minimumNights")}
                    />
                </FormField>
                <FormField
                    label="Subtotal mínimo do quarto (R$)"
                    hint="Opcional."
                    error={errors.minimumSubtotalAmount?.message}
                >
                    <Input
                        inputMode="decimal"
                        disabled={isSubmitting}
                        {...form.register("minimumSubtotalAmount")}
                    />
                </FormField>
                <FormField
                    label="Limite de usos"
                    hint="Opcional. Sem limite quando vazio."
                    error={errors.usageLimit?.message}
                >
                    <Input
                        type="number"
                        min={1}
                        disabled={isSubmitting}
                        {...form.register("usageLimit")}
                    />
                </FormField>
            </div>
            {isNew && (
                <Checkbox
                    label="Ativar a promoção ao criar"
                    disabled={isSubmitting}
                    {...form.register("isActive")}
                />
            )}
            <TargetsField
                targetGroups={targetGroups}
                selected={selectedTargets}
                error={errors.targets?.message}
                isDisabled={isSubmitting}
                onToggle={toggleTarget}
            />
            <div className="flex flex-wrap gap-2">
                <Button type="submit" isLoading={isSubmitting}>
                    {isNew ? "Criar promoção" : "Salvar promoção"}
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
