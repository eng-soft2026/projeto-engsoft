const TEST_PUBLISHABLE_KEY_PATTERN = /^pk_test_/;

export function getStripePublishableKey(
    publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
) {
    if (!publishableKey || !TEST_PUBLISHABLE_KEY_PATTERN.test(publishableKey)) {
        return "";
    }
    return publishableKey;
}
