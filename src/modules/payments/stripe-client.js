import { loadStripe } from "@stripe/stripe-js";
import { getStripePublishableKey } from "../../config/stripe-public.js";

let stripePromise = null;

export function loadStripeClient() {
    const publishableKey = getStripePublishableKey();
    if (!publishableKey) {
        return Promise.resolve(null);
    }
    stripePromise ??= loadStripe(publishableKey).catch((error) => {
        stripePromise = null;
        throw error;
    });
    return stripePromise;
}
