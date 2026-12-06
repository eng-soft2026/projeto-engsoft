"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
    CHECKOUT_CART_STORAGE_KEY,
    parseStoredCart,
    serializeCart,
} from "../modules/checkout/checkout-cart.js";

const CART_CHANGE_EVENT = "checkout-cart-change";

let cachedRawValue = null;
let cachedCart = null;

function readRawCart() {
    try {
        return window.localStorage.getItem(CHECKOUT_CART_STORAGE_KEY);
    } catch {
        return null;
    }
}

function getCartSnapshot() {
    const rawValue = readRawCart();
    if (rawValue !== cachedRawValue) {
        cachedRawValue = rawValue;
        cachedCart = parseStoredCart(rawValue);
    }
    return cachedCart;
}

function getServerCartSnapshot() {
    return null;
}

function subscribeToCart(onChange) {
    function handleStorage(event) {
        if (event.key === null || event.key === CHECKOUT_CART_STORAGE_KEY) {
            onChange();
        }
    }
    window.addEventListener("storage", handleStorage);
    window.addEventListener(CART_CHANGE_EVENT, onChange);
    return () => {
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener(CART_CHANGE_EVENT, onChange);
    };
}

function writeCart(cart) {
    try {
        if (cart) {
            window.localStorage.setItem(
                CHECKOUT_CART_STORAGE_KEY,
                serializeCart(cart),
            );
        } else {
            window.localStorage.removeItem(CHECKOUT_CART_STORAGE_KEY);
        }
    } catch {
        return false;
    }
    window.dispatchEvent(new Event(CART_CHANGE_EVENT));
    return true;
}

export function useCheckoutCart() {
    const cart = useSyncExternalStore(
        subscribeToCart,
        getCartSnapshot,
        getServerCartSnapshot,
    );
    const updateCart = useCallback(
        (update) => writeCart(update(getCartSnapshot())),
        [],
    );
    return { cart, updateCart };
}
