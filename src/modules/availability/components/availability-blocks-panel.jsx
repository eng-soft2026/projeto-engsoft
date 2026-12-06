"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Badge } from "../../../components/ui/badge.jsx";
import { Button } from "../../../components/ui/button.jsx";
import { CardTitle } from "../../../components/ui/card.jsx";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Select } from "../../../components/ui/select.jsx";
import { Textarea } from "../../../components/ui/textarea.jsx";
import { useApiForm } from "../../../hooks/use-api-form.js";
import { apiFetch } from "../../../lib/api-client.js";
import { ERROR_CODES } from "../../../lib/errors.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import {
    BLOCK_FORM_DEFAULT_VALUES,
    UNIT_BLOCK_TARGET,
    buildBlockRequestPath,
    createBlockFormSchema,
    isBlockRemovable,
    toBlockRequestBody,
} from "../block-form.js";

const BLOCK_FIELD_ERROR_CODES = Object.freeze({
    [ERROR_CODES.BLOCK_OVERLAP]: "startDate",
});

const DELETE_OUTCOME_MESSAGES = Object.freeze({
    DELETED: "Bloqueio excluído.",
    ENDED: "Bloqueio encerrado hoje.",
});

function describePeriod(block) {
    return `${formatCalendarDate(block.startDate)} até ${formatCalendarDate(block.endDate)}`;
}

function describeTarget(block, roomNumbers) {
    if (block.unitId) {
        return "Unidade inteira";
    }
    return `Quarto ${roomNumbers.get(block.roomId) ?? ""}`.trim();
}

function buildTargetOptions(rooms) {
    return [
        { value: UNIT_BLOCK_TARGET, label: "Unidade inteira" },
        ...rooms.map((room) => ({
            value: room.id,
            label: `Quarto ${room.number}`,
        })),
    ];
}

function showWarnings(block) {
    for (const warning of block?.warnings ?? []) {
        toast.warning(warning.message);
    }
}

export function BlockForm({ unitId, rooms, today, defaultTarget }) {
    const router = useRouter();
    const defaultValues = {
        ...BLOCK_FORM_DEFAULT_VALUES,
        target: defaultTarget ?? UNIT_BLOCK_TARGET,
    };
    const { form, onSubmit, formError, isSubmitting } = useApiForm({
        schema: createBlockFormSchema(today),
        defaultValues,
        submit: (values) =>
            apiFetch(buildBlockRequestPath(unitId, values.target), {
                method: "POST",
                body: toBlockRequestBody(values),
            }),
        successMessage: "Bloqueio criado.",
        fieldErrorCodes: BLOCK_FIELD_ERROR_CODES,
        onSuccess: (block) => {
            showWarnings(block);
            form.reset(defaultValues);
            router.refresh();
        },
    });
    const { errors } = form.formState;

    return (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
            <FormError message={formError} />
            <FormField
                label="Bloquear"
                error={errors.target?.message}
                isRequired
            >
                <Select
                    options={buildTargetOptions(rooms)}
                    isInvalid={Boolean(errors.target)}
                    {...form.register("target")}
                />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                    label="Data inicial"
                    error={errors.startDate?.message}
                    isRequired
                >
                    <Input
                        type="date"
                        min={today}
                        isInvalid={Boolean(errors.startDate)}
                        {...form.register("startDate")}
                    />
                </FormField>
                <FormField
                    label="Data final"
                    hint="Primeiro dia livre, como o check-out."
                    error={errors.endDate?.message}
                    isRequired
                >
                    <Input
                        type="date"
                        min={today}
                        isInvalid={Boolean(errors.endDate)}
                        {...form.register("endDate")}
                    />
                </FormField>
            </div>
            <FormField label="Motivo" error={errors.reason?.message} isRequired>
                <Textarea
                    rows={3}
                    isInvalid={Boolean(errors.reason)}
                    {...form.register("reason")}
                />
            </FormField>
            <div>
                <Button type="submit" isLoading={isSubmitting}>
                    Criar bloqueio
                </Button>
            </div>
        </form>
    );
}

function RemoveBlockButton({ block, label }) {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [isRemoving, setIsRemoving] = useState(false);

    async function removeBlock() {
        setIsRemoving(true);
        let result;
        try {
            result = await apiFetch(`/api/blocks/${block.id}`, {
                method: "DELETE",
            });
        } catch (error) {
            toast.error(resolveErrorMessage(error));
            setIsRemoving(false);
            return;
        }

        toast.success(
            DELETE_OUTCOME_MESSAGES[result?.outcome] ??
                DELETE_OUTCOME_MESSAGES.DELETED,
        );
        setIsRemoving(false);
        setIsOpen(false);
        router.refresh();
    }

    return (
        <>
            <Button
                variant="secondary"
                size="sm"
                aria-label={`Remover bloqueio ${label}`}
                onClick={() => setIsOpen(true)}
            >
                Remover
            </Button>
            <ConfirmDialog
                isOpen={isOpen}
                title="Remover bloqueio?"
                description="Um bloqueio que ainda não começou é excluído; um em andamento termina hoje."
                confirmLabel="Remover"
                isConfirming={isRemoving}
                onConfirm={removeBlock}
                onCancel={() => setIsOpen(false)}
            />
        </>
    );
}

function BlockItem({ block, roomNumbers, today, canOperate }) {
    const target = describeTarget(block, roomNumbers);
    const period = describePeriod(block);
    const isPast = !isBlockRemovable(block, today);

    return (
        <li className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                    <p className="text-foreground text-sm font-medium">
                        {target}: {period}
                    </p>
                    {isPast && <Badge>Encerrado</Badge>}
                </div>
                <p className="text-muted-foreground text-sm">{block.reason}</p>
            </div>
            {canOperate && !isPast && (
                <RemoveBlockButton
                    block={block}
                    label={`${target} ${period}`}
                />
            )}
        </li>
    );
}

export function AvailabilityBlocksPanel({
    unitId,
    rooms,
    blocks,
    today,
    canOperate,
    selectedRoomId,
}) {
    const roomNumbers = new Map(rooms.map((room) => [room.id, room.number]));

    return (
        <div className="flex flex-col gap-6">
            <section className="flex flex-col gap-3">
                <CardTitle>Bloqueios no período</CardTitle>
                {blocks.length === 0 ? (
                    <EmptyState
                        title="Nenhum bloqueio neste mês"
                        description="Bloqueie a unidade ou um quarto para impedir reservas em datas específicas."
                    />
                ) : (
                    <ul className="divide-border flex flex-col divide-y">
                        {blocks.map((block) => (
                            <BlockItem
                                key={block.id}
                                block={block}
                                roomNumbers={roomNumbers}
                                today={today}
                                canOperate={canOperate}
                            />
                        ))}
                    </ul>
                )}
            </section>
            {canOperate && (
                <section className="flex flex-col gap-3">
                    <CardTitle as="h3">Novo bloqueio</CardTitle>
                    <p className="text-muted-foreground text-sm">
                        Não é possível bloquear datas com reservas confirmadas
                        ou aguardando pagamento.
                    </p>
                    <BlockForm
                        key={selectedRoomId ?? UNIT_BLOCK_TARGET}
                        unitId={unitId}
                        rooms={rooms}
                        today={today}
                        defaultTarget={selectedRoomId}
                    />
                </section>
            )}
        </div>
    );
}
