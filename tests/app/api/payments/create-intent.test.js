import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../../../src/app/api/payments/create-intent/route.js";
import {
    ConflictError,
    ServiceUnavailableError,
} from "../../../../src/lib/errors.js";
import { buildPaymentIntentInput } from "../../../helpers/factories/index.js";
import { createJsonRequest } from "../../../helpers/http.js";

const { requireRole, createIntent } = vi.hoisted(() => ({
    requireRole: vi.fn(),
    createIntent: vi.fn(),
}));

vi.mock("../../../../src/modules/auth/guards.js", () => ({ requireRole }));
vi.mock("../../../../src/services/payment-service.js", () => ({
    paymentService: { createIntent },
}));

const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const URL = "http://localhost/api/payments/create-intent";
const PAYMENT = Object.freeze({ id: "payment-1", status: "PENDING" });

function postIntent(body) {
    return POST(createJsonRequest(URL, "POST", body));
}

describe("POST /api/payments/create-intent", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        requireRole.mockResolvedValue(CUSTOMER);
        createIntent.mockResolvedValue({ payment: PAYMENT, isCreated: true });
    });

    it("creates the intent for the customer without the amount of the body", async () => {
        const input = buildPaymentIntentInput();

        const response = await postIntent({ ...input, amount: "0.01" });

        expect(response.status).toBe(201);
        expect((await response.json()).data).toEqual(PAYMENT);
        expect(requireRole).toHaveBeenCalledWith(["CUSTOMER"]);
        expect(createIntent).toHaveBeenCalledWith(CUSTOMER, input);
    });

    it("answers 200 when the payment already existed", async () => {
        createIntent.mockResolvedValue({ payment: PAYMENT, isCreated: false });

        const response = await postIntent(buildPaymentIntentInput());

        expect(response.status).toBe(200);
    });

    it("answers 400 without calling the service for invalid data", async () => {
        const response = await postIntent(
            buildPaymentIntentInput({ installments: 13 }),
        );

        expect(response.status).toBe(400);
        expect(createIntent).not.toHaveBeenCalled();
    });

    it.each([
        [new ConflictError("HOLD_EXPIRED", "Expirou."), 409],
        [new ServiceUnavailableError("Indisponível."), 503],
    ])("maps %s to %i", async (error, status) => {
        createIntent.mockRejectedValue(error);

        const response = await postIntent(buildPaymentIntentInput());

        expect(response.status).toBe(status);
        expect((await response.json()).error.code).toBe(error.code);
    });
});
