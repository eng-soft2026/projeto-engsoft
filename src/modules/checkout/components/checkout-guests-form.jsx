"use client";

import { useFieldArray } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { CardTitle } from "../../../components/ui/card.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Input } from "../../../components/ui/input.jsx";
import { useApiForm } from "../../../hooks/use-api-form.js";
import { formatGuestCapacity } from "../../rooms/room-labels.js";
import {
    buildCheckoutGuestsDefaultValues,
    createCheckoutGuestsFormSchema,
    EMPTY_GUEST,
    toReservationGuests,
} from "../checkout-guests-form.js";
import { submitCheckout } from "../checkout-submission.js";

function readArrayError(error) {
    return error?.root?.message ?? error?.message;
}

function GuestFields({ form, roomIndex, guestIndex, canRemove, onRemove }) {
    const prefix = `rooms.${roomIndex}.guests.${guestIndex}`;
    const errors =
        form.formState.errors.rooms?.[roomIndex]?.guests?.[guestIndex];
    const position = guestIndex + 1;

    return (
        <fieldset className="border-border flex flex-col gap-3 rounded-md border p-4">
            <legend className="text-foreground px-1 text-sm font-medium">
                {`Hóspede ${position}`}
            </legend>
            <FormField
                label="Nome completo"
                error={errors?.fullName?.message}
                isRequired
            >
                <Input
                    autoComplete="off"
                    {...form.register(`${prefix}.fullName`)}
                />
            </FormField>
            <FormField
                label="CPF"
                hint="Com ou sem pontuação."
                error={errors?.cpf?.message}
                isRequired
            >
                <Input
                    inputMode="numeric"
                    placeholder="000.000.000-00"
                    {...form.register(`${prefix}.cpf`)}
                />
            </FormField>
            <FormField
                label="Data de nascimento"
                error={errors?.birthDate?.message}
                isRequired
            >
                <Input type="date" {...form.register(`${prefix}.birthDate`)} />
            </FormField>
            {canRemove && (
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onRemove}
                    aria-label={`Remover hóspede ${position}`}
                >
                    <Trash2 aria-hidden="true" className="size-4" />
                    Remover hóspede
                </Button>
            )}
        </fieldset>
    );
}

export function RoomGuestFields({ form, room, roomIndex }) {
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: `rooms.${roomIndex}.guests`,
    });
    const arrayError = readArrayError(
        form.formState.errors.rooms?.[roomIndex]?.guests,
    );
    const hasCapacity = room.maxGuests !== undefined;
    const canAddGuest = !hasCapacity || fields.length < room.maxGuests;

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
                <CardTitle as="h3">
                    {`Quarto ${room.number} · ${room.roomTypeName}`}
                </CardTitle>
                {hasCapacity && (
                    <p className="text-muted-foreground text-sm">
                        {formatGuestCapacity(room.maxGuests)}
                    </p>
                )}
            </div>
            {fields.map((field, guestIndex) => (
                <GuestFields
                    key={field.id}
                    form={form}
                    roomIndex={roomIndex}
                    guestIndex={guestIndex}
                    canRemove={fields.length > 1}
                    onRemove={() => remove(guestIndex)}
                />
            ))}
            {arrayError && (
                <p role="alert" className="text-danger text-xs">
                    {arrayError}
                </p>
            )}
            <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={!canAddGuest}
                onClick={() => append({ ...EMPTY_GUEST })}
            >
                <Plus aria-hidden="true" className="size-4" />
                {`Adicionar hóspede ao quarto ${room.number}`}
            </Button>
        </section>
    );
}

export function CheckoutGuestsForm({
    rooms,
    checkIn,
    checkOut,
    onReservationCreated,
    onSubmitError,
}) {
    const { form, onSubmit, formError, isSubmitting } = useApiForm({
        schema: createCheckoutGuestsFormSchema(rooms),
        defaultValues: buildCheckoutGuestsDefaultValues(rooms),
        submit: (values) =>
            submitCheckout({
                roomIds: rooms.map((room) => room.id),
                checkIn,
                checkOut,
                guests: toReservationGuests(values),
            }).catch((error) => {
                onSubmitError?.(error);
                throw error;
            }),
        successMessage: "Reserva criada. Siga para o pagamento.",
        onSuccess: onReservationCreated,
    });

    return (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
            <CardTitle as="h2">Hóspedes</CardTitle>
            <FormError message={formError} />
            {rooms.map((room, roomIndex) => (
                <RoomGuestFields
                    key={room.id}
                    form={form}
                    room={room}
                    roomIndex={roomIndex}
                />
            ))}
            <Button type="submit" isLoading={isSubmitting}>
                Confirmar reserva
            </Button>
        </form>
    );
}
