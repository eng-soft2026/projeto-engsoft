import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { loadStripe } = vi.hoisted(() => ({ loadStripe: vi.fn() }));

vi.mock("@stripe/stripe-js", () => ({ loadStripe }));

async function importClient() {
    const stripeClientModule =
        await import("../../../src/modules/payments/stripe-client.js");
    return stripeClientModule.loadStripeClient;
}

describe("loadStripeClient", () => {
    beforeEach(() => {
        vi.resetModules();
        loadStripe.mockReset();
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("does not load Stripe without a test publishable key", async () => {
        vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_live_fake");
        const loadStripeClient = await importClient();

        await expect(loadStripeClient()).resolves.toBeNull();
        expect(loadStripe).not.toHaveBeenCalled();
    });

    it("loads Stripe once with the public key", async () => {
        vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_fake");
        const stripe = { elements: vi.fn() };
        loadStripe.mockResolvedValue(stripe);
        const loadStripeClient = await importClient();

        await expect(loadStripeClient()).resolves.toBe(stripe);
        await expect(loadStripeClient()).resolves.toBe(stripe);
        expect(loadStripe).toHaveBeenCalledTimes(1);
        expect(loadStripe).toHaveBeenCalledWith("pk_test_fake");
    });

    it("tries again after a failed load", async () => {
        vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_fake");
        const stripe = { elements: vi.fn() };
        loadStripe
            .mockRejectedValueOnce(new Error("offline"))
            .mockResolvedValueOnce(stripe);
        const loadStripeClient = await importClient();

        await expect(loadStripeClient()).rejects.toThrow("offline");
        await expect(loadStripeClient()).resolves.toBe(stripe);
        expect(loadStripe).toHaveBeenCalledTimes(2);
    });
});
