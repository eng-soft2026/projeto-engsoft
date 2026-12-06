"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../../components/ui/button.jsx";
import { ConfirmDialog } from "../../../components/ui/confirm-dialog.jsx";
import { RESERVATION_HOLD } from "../../../constants/reservation-hold.js";
import { useCheckoutCart } from "../../../hooks/use-checkout-cart.js";
import {
    addRoomToCart,
    CHECKOUT_PATH,
    countCartRooms,
    isCartFull,
    isRoomInCart,
    removeRoomFromCart,
    requiresCartReplacement,
} from "../../checkout/checkout-cart.js";

export const CART_FULL_MESSAGE = `O carrinho aceita no máximo ${RESERVATION_HOLD.maxRooms} quartos.`;
export const CART_STORAGE_ERROR_MESSAGE =
    "Não foi possível salvar o carrinho neste navegador.";

function formatCartRoomCount(count) {
    return count === 1
        ? "1 quarto no carrinho"
        : `${count} quartos no carrinho`;
}

function InCartState({ cart, onRemove }) {
    return (
        <div className="flex flex-col gap-3">
            <p
                role="status"
                className="text-success flex items-center gap-2 text-sm font-medium"
            >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                No carrinho
            </p>
            <p className="text-muted-foreground text-sm">
                {formatCartRoomCount(countCartRooms(cart))}
            </p>
            <Link
                href={CHECKOUT_PATH}
                className="rounded-control bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:ring-ring inline-flex h-10 items-center justify-center px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
            >
                Ir para o checkout
            </Link>
            <Button type="button" variant="ghost" onClick={onRemove}>
                Remover do carrinho
            </Button>
        </div>
    );
}

export function RoomBookingPanel({
    roomId,
    unitId,
    checkIn,
    checkOut,
    isBookable,
    reason,
}) {
    const { cart, updateCart } = useCheckoutCart();
    const [isReplaceDialogOpen, setIsReplaceDialogOpen] = useState(false);
    const reasonId = useId();
    const item = { roomId, unitId, checkIn, checkOut };

    if (isBookable && isRoomInCart(cart, item)) {
        return (
            <InCartState
                cart={cart}
                onRemove={() =>
                    updateCart((current) => removeRoomFromCart(current, roomId))
                }
            />
        );
    }

    const isFull = isBookable && isCartFull(cart, item);
    const disabledReason = isFull ? CART_FULL_MESSAGE : reason;
    const isDisabled = !isBookable || isFull;

    function addRoom() {
        const isSaved = updateCart((current) => addRoomToCart(current, item));
        if (!isSaved) {
            toast.error(CART_STORAGE_ERROR_MESSAGE);
            return;
        }
        toast.success("Quarto adicionado ao carrinho.");
    }

    function handleReserve() {
        if (requiresCartReplacement(cart, item)) {
            setIsReplaceDialogOpen(true);
            return;
        }
        addRoom();
    }

    function handleConfirmReplace() {
        setIsReplaceDialogOpen(false);
        addRoom();
    }

    return (
        <div className="flex flex-col gap-2">
            <Button
                type="button"
                onClick={handleReserve}
                disabled={isDisabled}
                aria-describedby={disabledReason ? reasonId : undefined}
            >
                <ShoppingCart aria-hidden="true" className="size-4" />
                Reservar
            </Button>
            {disabledReason && (
                <p id={reasonId} className="text-muted-foreground text-sm">
                    {disabledReason}
                </p>
            )}
            <ConfirmDialog
                isOpen={isReplaceDialogOpen}
                title="Substituir o carrinho?"
                description="O carrinho tem quartos de outra unidade ou de outras datas. Uma reserva reúne só quartos da mesma unidade e da mesma estadia."
                confirmLabel="Substituir"
                variant="primary"
                onConfirm={handleConfirmReplace}
                onCancel={() => setIsReplaceDialogOpen(false)}
            />
        </div>
    );
}
