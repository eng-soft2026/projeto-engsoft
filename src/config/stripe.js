const TEST_KEY_PATTERN = /^(sk|rk)_test_/;

export function getStripeConfig(env = process.env) {
    return Object.freeze({ secretKey: env.STRIPE_SECRET_KEY ?? "" });
}

export function isStripeTestKey(secretKey) {
    return TEST_KEY_PATTERN.test(secretKey);
}
