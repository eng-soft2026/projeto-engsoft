"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "../../../components/ui/button.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { Textarea } from "../../../components/ui/textarea.jsx";
import { useApiForm } from "../../../hooks/use-api-form.js";
import { apiFetch } from "../../../lib/api-client.js";
import { RoomGuestFields } from "../../checkout/components/checkout-guests-form.jsx";
import { formatPrice } from "../../room-types/room-type-labels.js";
import {
    buildChangeDefaultValues,
    createChangeFormSchema,
    RESERVATION_CHANGE_MODES,
    toChangePayload,
} from "../change-reservation-form.js";

const MODE_OPTIONS = Object.freeze([
    { mode: RESERVATION_CHANGE_MODES.GUESTS, label: "Alterar hóspedes" },
    { mode: RESERVATION_CHANGE_MODES.STAY, label: "Alterar datas" },
]);

const SUCCESS_MESSAGES = Object.freeze({
    [RESERVATION_CHANGE_MODES.GUESTS]: "Hóspedes atualizados.",
    [RESERVATION_CHANGE_MODES.STAY]:
        "Reserva alterada. Conclua o pagamento da nova estadia.",
});

function RefundSummary({ mode, refunds }) {
    if (mode !== RESERVATION_CHANGE_MODES.STAY) {
        return (
            <p className="text-muted-foreground text-sm">
                A troca de hóspedes não altera valores nem pagamento.
            </p>
        );
    }

    return (
        <div className="flex flex-col gap-2 text-sm">
            {refunds.length > 0 ? (
                <ul className="flex flex-col gap-1">
                    {refunds.map((refund) => (
                        <li
                            key={refund.reservationRoomId}
                            className="text-foreground"
                        >
                            {`Quarto ${refund.roomNumber}: reembolso de ${formatPrice(refund.amount)}`}
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-foreground">
                    Nenhum valor pago a reembolsar.
                </p>
            )}
            <p className="text-muted-foreground">
                A nova estadia gera um novo pagamento, com o preço das novas
                datas, a concluir em até 15 minutos.
            </p>
        </div>
    );
}

function StayDateFields({ form }) {
    const { errors } = form.formState;
    return (
        <div className="grid gap-3 sm:grid-cols-2">
            <FormField
                label="Novo check-in"
                error={errors.checkIn?.message}
                isRequired
            >
                <Input type="date" {...form.register("checkIn")} />
            </FormField>
            <FormField
                label="Novo check-out"
                error={errors.checkOut?.message}
                isRequired
            >
                <Input type="date" {...form.register("checkOut")} />
            </FormField>
        </div>
    );
}

function ChangeReasonField({ form }) {
    return (
        <FormField
            label="Motivo da alteração"
            hint="Obrigatório. Fica registrado no log de auditoria."
            error={form.formState.errors.reason?.message}
            isRequired
        >
            <Textarea {...form.register("reason")} />
        </FormField>
    );
}

function ChangeReservationForm({
    mode,
    endpoint,
    rooms,
    checkIn,
    checkOut,
    refunds,
    isReasonRequired,
}) {
    const router = useRouter();
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const options = { isReasonRequired };
    const { form, onSubmit, formError, isSubmitting } = useApiForm({
        schema: createChangeFormSchema(mode, rooms, options),
        defaultValues: buildChangeDefaultValues({
            rooms,
            checkIn,
            checkOut,
            isReasonRequired,
        }),
        submit: (values) =>
            apiFetch(endpoint, {
                method: "PATCH",
                body: toChangePayload(mode, values, options),
            }),
        successMessage: SUCCESS_MESSAGES[mode],
        onSuccess: () => router.refresh(),
    });

    async function openConfirmation(event) {
        event.preventDefault();
        const isValid = await form.trigger();
        if (isValid) {
            setIsConfirmOpen(true);
        }
    }

    async function confirmChange() {
        await onSubmit();
        setIsConfirmOpen(false);
    }

    return (
        <form
            onSubmit={openConfirmation}
            noValidate
            className="flex flex-col gap-6"
        >
            <FormError message={formError} />
            {mode === RESERVATION_CHANGE_MODES.STAY && (
                <StayDateFields form={form} />
            )}
            {rooms.map((room, roomIndex) => (
                <RoomGuestFields
                    key={room.id}
                    form={form}
                    room={room}
                    roomIndex={roomIndex}
                />
            ))}
            {isReasonRequired && <ChangeReasonField form={form} />}
            <Button type="submit" className="self-start">
                Revisar alteração
            </Button>
            <ConfirmDialog
                isOpen={isConfirmOpen}
                title="Confirmar alteração da reserva?"
                confirmLabel="Confirmar alteração"
                cancelLabel="Voltar"
                variant="primary"
                isConfirming={isSubmitting}
                onConfirm={confirmChange}
                onCancel={() => setIsConfirmOpen(false)}
            >
                <RefundSummary mode={mode} refunds={refunds} />
            </ConfirmDialog>
        </form>
    );
}

export function ChangeReservationPanel({
    reservationId,
    rooms,
    checkIn,
    checkOut,
    refunds,
    endpoint = `/api/reservations/${reservationId}`,
    isReasonRequired = false,
}) {
    const [mode, setMode] = useState(null);

    return (
        <Card className="flex flex-col gap-4">
            <CardTitle>Alterar reserva</CardTitle>
            <p className="text-muted-foreground text-sm">
                Alterações são permitidas até 24 horas antes do check-in. Os
                quartos continuam os mesmos e o CPF de cada hóspede deve ser
                informado novamente.
            </p>
            <div className="flex flex-wrap gap-2">
                {MODE_OPTIONS.map((option) => (
                    <Button
                        key={option.mode}
                        variant={mode === option.mode ? "primary" : "secondary"}
                        size="sm"
                        aria-pressed={mode === option.mode}
                        onClick={() => setMode(option.mode)}
                    >
                        {option.label}
                    </Button>
                ))}
            </div>
            {mode && (
                <ChangeReservationForm
                    key={mode}
                    mode={mode}
                    endpoint={endpoint}
                    rooms={rooms}
                    checkIn={checkIn}
                    checkOut={checkOut}
                    refunds={refunds}
                    isReasonRequired={isReasonRequired}
                />
            )}
        </Card>
    );
}
