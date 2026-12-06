"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ShoppingCart } from "lucide-react";
import { Badge } from "../../../components/ui/badge.jsx";
import { Button } from "../../../components/ui/button.jsx";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { EmptyState } from "../../../components/ui/empty-state.jsx";
import { Spinner } from "../../../components/ui/spinner.jsx";
import { useCheckoutCart } from "../../../hooks/use-checkout-cart.js";
import { ERROR_CODES } from "../../../lib/errors.js";
import { formatCalendarDate } from "../../../utils/calendar-date.js";
import { removeRoomFromCart } from "../checkout-cart.js";
import {
    EMPTY_CART_MESSAGE,
    formatCartRoomLabel,
    INVALID_CART_MESSAGE,
    UNAVAILABLE_ROOMS_MESSAGE,
} from "../checkout-presenter.js";
import { buildCartCheckoutHref } from "../checkout-query.js";
import { CheckoutGuestsForm } from "./checkout-guests-form.jsx";
import { CheckoutPriceSummary } from "./checkout-price-summary.jsx";
import { CheckoutReservationResult } from "./checkout-reservation-result.jsx";

const SEARCH_PATH = "/search";

function Notice({ children }) {
    return (
        <p
            role="alert"
            className="text-warning flex items-start gap-2 text-sm font-medium"
        >
            <AlertTriangle aria-hidden="true" className="mt-0.5 size-4" />
            {children}
        </p>
    );
}

function SearchLink() {
    return (
        <Link
            href={SEARCH_PATH}
            className="text-primary text-sm font-medium underline-offset-4 hover:underline"
        >
            Buscar quartos
        </Link>
    );
}

function CartProblem({ message, onClear }) {
    return (
        <Card className="flex flex-col items-start gap-4">
            <Notice>{message}</Notice>
            <Button type="button" variant="secondary" onClick={onClear}>
                Esvaziar carrinho
            </Button>
        </Card>
    );
}

function StayHeader({ checkout }) {
    const { unit } = checkout;
    return (
        <div className="flex flex-col gap-1">
            <CardTitle as="h2">{`${unit.hotelName} · ${unit.name}`}</CardTitle>
            <p className="text-muted-foreground text-sm">
                {`Check-in ${formatCalendarDate(checkout.checkIn)} a partir de ${unit.checkInTime} · Check-out ${formatCalendarDate(checkout.checkOut)} até ${unit.checkOutTime}`}
            </p>
        </div>
    );
}

function CartRoomList({ cartRooms, onRemove }) {
    return (
        <ul className="flex flex-col gap-2">
            {cartRooms.map((room) => {
                const label = formatCartRoomLabel(room);
                return (
                    <li
                        key={room.id}
                        className="border-border flex items-center justify-between gap-3 border-b pb-2"
                    >
                        <span className="text-foreground flex items-center gap-2 text-sm">
                            {label}
                            {!room.isAvailable && (
                                <Badge tone="warning">Indisponível</Badge>
                            )}
                        </span>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onRemove(room.id)}
                            aria-label={`Remover ${label} do carrinho`}
                        >
                            Remover
                        </Button>
                    </li>
                );
            })}
        </ul>
    );
}

function CheckoutContent({ checkout, onRemoveRoom, onClear, onCreated }) {
    const router = useRouter();
    const [submitNotice, setSubmitNotice] = useState(null);

    if (checkout.error) {
        return <CartProblem message={checkout.error} onClear={onClear} />;
    }

    function handleSubmitError(error) {
        if (error?.code === ERROR_CODES.ROOM_NOT_AVAILABLE) {
            setSubmitNotice(UNAVAILABLE_ROOMS_MESSAGE);
            router.refresh();
        }
    }

    const canBook = !checkout.hasUnavailableRooms && checkout.rooms.length > 0;

    return (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
            <div className="flex flex-col gap-6">
                <Card className="flex flex-col gap-4">
                    <StayHeader checkout={checkout} />
                    {checkout.hasUnavailableRooms && (
                        <Notice>{UNAVAILABLE_ROOMS_MESSAGE}</Notice>
                    )}
                    {!checkout.hasUnavailableRooms && submitNotice && (
                        <Notice>{submitNotice}</Notice>
                    )}
                    <CartRoomList
                        cartRooms={checkout.cartRooms}
                        onRemove={onRemoveRoom}
                    />
                </Card>
                {canBook && (
                    <Card>
                        <CheckoutGuestsForm
                            rooms={checkout.rooms}
                            checkIn={checkout.checkIn}
                            checkOut={checkout.checkOut}
                            onReservationCreated={onCreated}
                            onSubmitError={handleSubmitError}
                        />
                    </Card>
                )}
            </div>
            {checkout.totals && (
                <Card className="h-fit">
                    <CheckoutPriceSummary
                        nightCount={checkout.nightCount}
                        rooms={checkout.rooms}
                        totals={checkout.totals}
                    />
                </Card>
            )}
        </div>
    );
}

export function CheckoutView({ currentHref, checkout }) {
    const router = useRouter();
    const { cart, updateCart } = useCheckoutCart();
    const [reservation, setReservation] = useState(null);
    const cartHref = buildCartCheckoutHref(cart);
    const isSyncing =
        !reservation && cartHref !== null && cartHref !== currentHref;

    useEffect(() => {
        if (isSyncing) {
            router.replace(cartHref);
        }
    }, [isSyncing, cartHref, router]);

    function clearCart() {
        updateCart(() => null);
    }

    function handleCreated(createdReservation) {
        setReservation(createdReservation);
        clearCart();
    }

    if (reservation) {
        return <CheckoutReservationResult reservation={reservation} />;
    }
    if (!cart) {
        return (
            <EmptyState
                icon={ShoppingCart}
                title="Carrinho vazio"
                description={EMPTY_CART_MESSAGE}
                action={<SearchLink />}
            />
        );
    }
    if (!cartHref) {
        return (
            <CartProblem message={INVALID_CART_MESSAGE} onClear={clearCart} />
        );
    }
    if (isSyncing || !checkout) {
        return <Spinner label="Carregando o carrinho" />;
    }
    return (
        <CheckoutContent
            key={currentHref}
            checkout={checkout}
            onRemoveRoom={(roomId) =>
                updateCart((current) => removeRoomFromCart(current, roomId))
            }
            onClear={clearCart}
            onCreated={handleCreated}
        />
    );
}
