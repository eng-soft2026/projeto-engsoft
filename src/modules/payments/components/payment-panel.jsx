"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, LoaderCircle } from "lucide-react";
import { Button } from "../../../components/ui/button.jsx";
import { CardTitle } from "../../../components/ui/card.jsx";
import { FormError } from "../../../components/ui/form-error.jsx";
import { FormField } from "../../../components/ui/form-field.jsx";
import { Select } from "../../../components/ui/select.jsx";
import {
    MIN_INSTALLMENTS,
    PAYMENT_METHODS,
} from "../../../constants/payment.js";
import { apiFetch } from "../../../lib/api-client.js";
import { resolveErrorMessage } from "../../../lib/error-messages.js";
import { buildReservationHref } from "../../reservations/reservation-labels.js";
import { formatPrice } from "../../room-types/room-type-labels.js";
import { buildConfirmationHref } from "../payment-confirmation.js";
import {
    buildPaymentReturnUrl,
    canChooseInstallments,
    CONFIRMATION_POLL_INTERVAL_MS,
    isPaymentPending,
    isPaymentSettled,
    listInstallmentOptions,
    PAYMENT_CONFIRMED_MESSAGE,
    PAYMENT_CONFIRMING_MESSAGE,
    PAYMENT_DECLINED_MESSAGE,
    PAYMENT_METHOD_OPTIONS,
    PAYMENT_NOT_CONFIRMED_MESSAGE,
    PAYMENT_PHASES,
    resolveInstallments,
    STRIPE_UNAVAILABLE_MESSAGE,
} from "../payment-form.js";
import { loadStripeClient } from "../stripe-client.js";

const STRIPE_LOCALE = "pt-BR";
const INSTALLMENTS_HINT =
    "Parcelamento sem juros para hospedagens acima de R$ 1.500,00.";

function ReservationLink({ href, children }) {
    return (
        <Link
            href={href}
            className="text-primary text-sm font-medium underline-offset-4 hover:underline"
        >
            {children}
        </Link>
    );
}

function PaymentOptionsForm({
    method,
    installments,
    maxInstallments,
    isBusy,
    onMethodChange,
    onInstallmentsChange,
    onSubmit,
}) {
    return (
        <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
                event.preventDefault();
                onSubmit();
            }}
        >
            <FormField label="Forma de pagamento">
                <Select
                    name="method"
                    value={method}
                    options={PAYMENT_METHOD_OPTIONS}
                    onChange={(event) => onMethodChange(event.target.value)}
                />
            </FormField>
            {canChooseInstallments(method, maxInstallments) && (
                <FormField label="Parcelas" hint={INSTALLMENTS_HINT}>
                    <Select
                        name="installments"
                        value={String(installments)}
                        options={listInstallmentOptions(maxInstallments)}
                        onChange={(event) =>
                            onInstallmentsChange(
                                Number.parseInt(event.target.value, 10),
                            )
                        }
                    />
                </FormField>
            )}
            <Button type="submit" isLoading={isBusy}>
                Continuar para o pagamento
            </Button>
        </form>
    );
}

function StripePaymentElement({ stripe, clientSecret, elementsRef }) {
    const containerRef = useRef(null);

    useEffect(() => {
        const elements = stripe.elements({
            clientSecret,
            locale: STRIPE_LOCALE,
        });
        const paymentElement = elements.create("payment");
        paymentElement.mount(containerRef.current);
        elementsRef.current = elements;
        return () => {
            elementsRef.current = null;
            paymentElement.destroy();
        };
    }, [stripe, clientSecret, elementsRef]);

    return <div ref={containerRef} data-testid="stripe-payment-element" />;
}

function ConfirmingPayment({ reservationId, errorMessage }) {
    if (errorMessage) {
        return (
            <div className="flex flex-col items-start gap-2">
                <FormError message={errorMessage} />
                <ReservationLink href={buildReservationHref(reservationId)}>
                    Ver reserva
                </ReservationLink>
            </div>
        );
    }
    return (
        <p
            role="status"
            className="text-foreground flex items-center gap-2 text-sm"
        >
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            {PAYMENT_CONFIRMING_MESSAGE}
        </p>
    );
}

function ConfirmedPayment({ reservationId }) {
    return (
        <div className="flex flex-col items-start gap-2">
            <p
                role="status"
                className="text-success flex items-center gap-2 text-sm font-medium"
            >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                {PAYMENT_CONFIRMED_MESSAGE}
            </p>
            <ReservationLink href={buildConfirmationHref(reservationId)}>
                Ver confirmação
            </ReservationLink>
        </div>
    );
}

function useServerConfirmation({
    reservationId,
    isActive,
    fetchApi,
    pollIntervalMs,
    setPhase,
    setErrorMessage,
}) {
    useEffect(() => {
        if (!isActive) {
            return undefined;
        }
        let timeoutId = null;
        let isCancelled = false;
        async function poll() {
            try {
                const current = await fetchApi(
                    `/api/reservations/${reservationId}`,
                );
                if (isCancelled) {
                    return;
                }
                if (isPaymentSettled(current)) {
                    setPhase(PAYMENT_PHASES.CONFIRMED);
                    return;
                }
                if (!isPaymentPending(current)) {
                    setErrorMessage(PAYMENT_NOT_CONFIRMED_MESSAGE);
                    return;
                }
            } catch {
                if (isCancelled) {
                    return;
                }
            }
            timeoutId = setTimeout(poll, pollIntervalMs);
        }
        poll();
        return () => {
            isCancelled = true;
            clearTimeout(timeoutId);
        };
    }, [
        isActive,
        reservationId,
        fetchApi,
        pollIntervalMs,
        setPhase,
        setErrorMessage,
    ]);
}

export function PaymentPanel({
    reservation,
    loadStripe = loadStripeClient,
    fetchApi = apiFetch,
    pollIntervalMs = CONFIRMATION_POLL_INTERVAL_MS,
}) {
    const maxInstallments = reservation.maxInstallments ?? MIN_INSTALLMENTS;
    const [method, setMethod] = useState(PAYMENT_METHODS.CREDIT_CARD);
    const [installments, setInstallments] = useState(MIN_INSTALLMENTS);
    const [phase, setPhase] = useState(PAYMENT_PHASES.CHOOSING);
    const [session, setSession] = useState(null);
    const [errorMessage, setErrorMessage] = useState(null);
    const [isBusy, setIsBusy] = useState(false);
    const elementsRef = useRef(null);

    useServerConfirmation({
        reservationId: reservation.id,
        isActive: phase === PAYMENT_PHASES.CONFIRMING && !errorMessage,
        fetchApi,
        pollIntervalMs,
        setPhase,
        setErrorMessage,
    });

    async function loadStripeSafely() {
        try {
            return await loadStripe();
        } catch {
            return null;
        }
    }

    async function startPayment() {
        setIsBusy(true);
        setErrorMessage(null);
        try {
            const stripe = await loadStripeSafely();
            if (!stripe) {
                setErrorMessage(STRIPE_UNAVAILABLE_MESSAGE);
                return;
            }
            const intent = await fetchApi("/api/payments/create-intent", {
                method: "POST",
                body: {
                    reservationId: reservation.id,
                    method,
                    installments: resolveInstallments(
                        method,
                        installments,
                        maxInstallments,
                    ),
                },
            });
            setSession({ stripe, clientSecret: intent.clientSecret });
            setPhase(PAYMENT_PHASES.PAYING);
        } catch (error) {
            setErrorMessage(resolveErrorMessage(error));
        } finally {
            setIsBusy(false);
        }
    }

    async function confirmPayment() {
        setIsBusy(true);
        setErrorMessage(null);
        try {
            const { error } = await session.stripe.confirmPayment({
                elements: elementsRef.current,
                redirect: "if_required",
                confirmParams: {
                    return_url: buildPaymentReturnUrl(
                        reservation.id,
                        window.location.origin,
                    ),
                },
            });
            if (error) {
                setErrorMessage(error.message || PAYMENT_DECLINED_MESSAGE);
                return;
            }
            setPhase(PAYMENT_PHASES.CONFIRMING);
        } catch {
            setErrorMessage(STRIPE_UNAVAILABLE_MESSAGE);
        } finally {
            setIsBusy(false);
        }
    }

    function changeMethod() {
        setSession(null);
        setErrorMessage(null);
        setPhase(PAYMENT_PHASES.CHOOSING);
    }

    if (phase === PAYMENT_PHASES.CONFIRMED) {
        return <ConfirmedPayment reservationId={reservation.id} />;
    }
    if (phase === PAYMENT_PHASES.CONFIRMING) {
        return (
            <ConfirmingPayment
                reservationId={reservation.id}
                errorMessage={errorMessage}
            />
        );
    }
    return (
        <section className="flex flex-col gap-4" aria-label="Pagamento">
            <CardTitle as="h3">Pagamento</CardTitle>
            {phase === PAYMENT_PHASES.CHOOSING ? (
                <PaymentOptionsForm
                    method={method}
                    installments={installments}
                    maxInstallments={maxInstallments}
                    isBusy={isBusy}
                    onMethodChange={setMethod}
                    onInstallmentsChange={setInstallments}
                    onSubmit={startPayment}
                />
            ) : (
                <>
                    <StripePaymentElement
                        stripe={session.stripe}
                        clientSecret={session.clientSecret}
                        elementsRef={elementsRef}
                    />
                    <Button
                        type="button"
                        isLoading={isBusy}
                        onClick={confirmPayment}
                    >
                        {`Pagar ${formatPrice(reservation.totals.totalAmount)}`}
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        disabled={isBusy}
                        onClick={changeMethod}
                    >
                        Trocar forma de pagamento
                    </Button>
                </>
            )}
            <FormError message={errorMessage} />
        </section>
    );
}
