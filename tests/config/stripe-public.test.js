import { describe, expect, it } from "vitest";
import { getStripePublishableKey } from "../../src/config/stripe-public.js";

describe("getStripePublishableKey", () => {
    it.each([
        ["pk_test_fake", "pk_test_fake"],
        ["pk_live_fake", ""],
        ["sk_test_fake", ""],
        ["", ""],
        [undefined, ""],
    ])("exposes only test mode publishable keys: %s", (key, expected) => {
        expect(getStripePublishableKey(key)).toBe(expected);
    });
});
