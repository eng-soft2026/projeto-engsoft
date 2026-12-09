import { describe, expect, it } from "vitest";
import { getStripeConfig, isStripeTestKey } from "../../src/config/stripe.js";

describe("stripe config", () => {
    it("reads the secrets from the environment", () => {
        expect(
            getStripeConfig({
                STRIPE_SECRET_KEY: "sk_test_fake",
                STRIPE_WEBHOOK_SECRET: "whsec_test",
            }),
        ).toEqual({ secretKey: "sk_test_fake", webhookSecret: "whsec_test" });
        expect(getStripeConfig({})).toEqual({
            secretKey: "",
            webhookSecret: "",
        });
    });

    it.each([
        ["sk_test_fake", true],
        ["rk_test_fake", true],
        ["sk_live_fake", false],
        ["pk_test_fake", false],
        ["", false],
    ])("accepts only test mode secret keys: %s", (secretKey, isAccepted) => {
        expect(isStripeTestKey(secretKey)).toBe(isAccepted);
    });
});
