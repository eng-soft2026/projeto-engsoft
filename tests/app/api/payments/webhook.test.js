import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../../../src/app/api/payments/webhook/route.js";
import {
    ServiceUnavailableError,
    ValidationError,
} from "../../../../src/lib/errors.js";
import { logger } from "../../../../src/lib/logger.js";

const { processWebhook } = vi.hoisted(() => ({ processWebhook: vi.fn() }));

vi.mock("../../../../src/services/payment-webhook-service.js", () => ({
    paymentWebhookService: { processWebhook },
}));

const RAW_BODY = '{ "id":"evt_1",  "type":"payment_intent.succeeded" }';

function postWebhook(headers = { "stripe-signature": "assinatura" }) {
    return POST(
        new Request("http://localhost/api/payments/webhook", {
            method: "POST",
            headers,
            body: RAW_BODY,
        }),
    );
}

describe("POST /api/payments/webhook", () => {
    beforeEach(() => {
        processWebhook.mockReset().mockResolvedValue({ outcome: "CONFIRMED" });
    });

    it("hands the untouched body and the signature to the service", async () => {
        const response = await postWebhook();

        expect(response.status).toBe(200);
        expect((await response.json()).data).toEqual({ received: true });
        expect(processWebhook).toHaveBeenCalledWith(RAW_BODY, "assinatura");
    });

    it("passes null when the signature header is missing", async () => {
        await postWebhook({});

        expect(processWebhook).toHaveBeenCalledWith(RAW_BODY, null);
    });

    it.each([
        [new ValidationError("A assinatura do webhook é inválida."), 400],
        [new ServiceUnavailableError("indisponível"), 503],
    ])("translates %s", async (error, status) => {
        processWebhook.mockRejectedValue(error);

        expect((await postWebhook()).status).toBe(status);
    });

    it("answers 500 on an unexpected error so Stripe sends it again", async () => {
        vi.spyOn(logger, "error").mockImplementation(() => {});
        processWebhook.mockRejectedValue(new Error("MySQL down"));

        expect((await postWebhook()).status).toBe(500);
    });
});
