"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, CircleX, LoaderCircle } from "lucide-react";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { apiFetch } from "../../../lib/api-client.js";
import {
    buildReservationHref,
    buildReservationsHref,
} from "../../reservations/reservation-labels.js";
import { DEFAULT_RESERVATION_TAB } from "../../reservations/reservation-tabs.js";
import {
    AmountList,
    StayCard,
} from "../../reservations/components/reservation-detail-parts.jsx";
import { CONFIRMATION_POLL_INTERVAL_MS } from "../payment-form.js";
import {
    CONFIRMATION_STATES,
    CONFIRMATION_TITLES,
    CONFIRMED_DESCRIPTION,
    describeDeclinedReservation,
    MAX_CONFIRMATION_POLLS,
    PENDING_DESCRIPTION,
    PENDING_TIMEOUT_DESCRIPTION,
    resolveConfirmationState,
} from "../payment-confirmation.js";

const LINK_CLASS_NAME =
    "text-primary focus-visible:ring-ring rounded-control text-sm font-medium underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none";

const STATE_STYLES = Object.freeze({
    [CONFIRMATION_STATES.CONFIRMED]: {
        Icon: CheckCircle2,
        className: "text-success",
    },
    [CONFIRMATION_STATES.PENDING]: {
        Icon: LoaderCircle,
        className: "text-warning",
        iconClassName: "animate-spin",
    },
    [CONFIRMATION_STATES.DECLINED]: {
        Icon: CircleX,
        className: "text-danger",
    },
});

function describeState({ state, reservation, now, isTimedOut }) {
    if (state === CONFIRMATION_STATES.CONFIRMED) {
        return CONFIRMED_DESCRIPTION;
    }
    if (state === CONFIRMATION_STATES.DECLINED) {
        return describeDeclinedReservation(reservation, now);
    }
    return isTimedOut ? PENDING_TIMEOUT_DESCRIPTION : PENDING_DESCRIPTION;
}

function ConfirmationStatus({ state, description }) {
    const { Icon, className, iconClassName = "" } = STATE_STYLES[state];
    return (
        <div role="status" className="flex flex-col gap-1">
            <p
                className={`flex items-center gap-2 text-lg font-semibold ${className}`}
            >
                <Icon
                    aria-hidden="true"
                    className={`size-5 ${iconClassName}`}
                />
                {CONFIRMATION_TITLES[state]}
            </p>
            <p className="text-muted-foreground text-sm">{description}</p>
        </div>
    );
}

function readCurrentDate() {
    return new Date();
}

function useConfirmationPolling({
    reservationId,
    isActive,
    pollCount,
    fetchApi,
    pollIntervalMs,
    getNow,
    setReservation,
    setNow,
    setPollCount,
}) {
    useEffect(() => {
        if (!isActive) {
            return undefined;
        }
        let isCancelled = false;
        const timeoutId = setTimeout(async () => {
            const current = await fetchApi(
                `/api/reservations/${reservationId}`,
            ).catch(() => null);
            if (isCancelled) {
                return;
            }
            if (current) {
                setReservation(current);
            }
            setNow(getNow());
            setPollCount(pollCount + 1);
        }, pollIntervalMs);
        return () => {
            isCancelled = true;
            clearTimeout(timeoutId);
        };
    }, [
        isActive,
        pollCount,
        reservationId,
        fetchApi,
        pollIntervalMs,
        getNow,
        setReservation,
        setNow,
        setPollCount,
    ]);
}

export function ReservationConfirmation({
    reservation: initialReservation,
    now: initialNow,
    redirectStatus = null,
    fetchApi = apiFetch,
    pollIntervalMs = CONFIRMATION_POLL_INTERVAL_MS,
    maxPolls = MAX_CONFIRMATION_POLLS,
    getNow = readCurrentDate,
}) {
    const [reservation, setReservation] = useState(initialReservation);
    const [now, setNow] = useState(() => new Date(initialNow));
    const [pollCount, setPollCount] = useState(0);
    const state = resolveConfirmationState(reservation, {
        now,
        redirectStatus,
    });
    const isTimedOut = pollCount >= maxPolls;

    useConfirmationPolling({
        reservationId: reservation.id,
        isActive: state === CONFIRMATION_STATES.PENDING && !isTimedOut,
        pollCount,
        fetchApi,
        pollIntervalMs,
        getNow,
        setReservation,
        setNow,
        setPollCount,
    });

    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-foreground text-2xl font-semibold">
                    {reservation.hotel?.name ?? "Reserva"}
                </h1>
                <p className="text-muted-foreground text-sm">
                    {reservation.unit && `${reservation.unit.name} · `}
                    Código {reservation.code}
                </p>
            </header>
            <Card className="flex flex-col gap-4">
                <ConfirmationStatus
                    state={state}
                    description={describeState({
                        state,
                        reservation,
                        now,
                        isTimedOut,
                    })}
                />
                <div className="flex flex-wrap gap-4">
                    <Link
                        href={buildReservationHref(reservation.id)}
                        className={LINK_CLASS_NAME}
                    >
                        Ver reserva
                    </Link>
                    <Link
                        href={buildReservationsHref({
                            tab: DEFAULT_RESERVATION_TAB,
                        })}
                        className={LINK_CLASS_NAME}
                    >
                        Minhas reservas
                    </Link>
                </div>
            </Card>
            <StayCard reservation={reservation} />
            <Card className="flex flex-col gap-3">
                <CardTitle>Valores</CardTitle>
                <AmountList
                    amounts={reservation.totals}
                    totalLabel="Total da reserva"
                    total={reservation.totals.totalAmount}
                />
            </Card>
        </div>
    );
}
