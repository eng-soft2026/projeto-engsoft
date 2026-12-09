import { describe, expect, it, vi } from "vitest";
import { createRefundHandler } from "../../../src/workers/handlers/refund-handler.js";

const REFUND_ID = "11111111-1111-4111-8111-111111111111";

function buildHandler() {
    const refundService = {
        processRefund: vi.fn(async () => ({ outcome: "COMPLETED" })),
        dispatchStaleRefunds: vi.fn(async () => ({ dispatchedCount: 0 })),
    };
    return {
        refundService,
        handler: createRefundHandler({ refundService }),
    };
}

describe("createRefundHandler", () => {
    it("processes the refund of the payload with the current attempt", async () => {
        const { handler, refundService } = buildHandler();

        await handler.handle({ refundId: REFUND_ID }, { attempt: 2 });

        expect(handler.type).toBe("refund.process");
        expect(refundService.processRefund).toHaveBeenCalledWith(REFUND_ID, {
            attempt: 2,
        });
        expect(refundService.dispatchStaleRefunds).not.toHaveBeenCalled();
    });

    it("republishes the waiting refunds on the scheduled empty payload", async () => {
        const { handler, refundService } = buildHandler();

        await handler.handle({}, { attempt: 1 });

        expect(refundService.dispatchStaleRefunds).toHaveBeenCalledTimes(1);
        expect(refundService.processRefund).not.toHaveBeenCalled();
    });

    it("lets a failure reach the worker so the job is retried", async () => {
        const { handler, refundService } = buildHandler();
        refundService.processRefund.mockRejectedValue(new Error("Stripe down"));

        await expect(
            handler.handle({ refundId: REFUND_ID }, { attempt: 1 }),
        ).rejects.toThrow("Stripe down");
    });

    it("accepts only an optional refund id", () => {
        const { handler } = buildHandler();

        expect(handler.payloadSchema.safeParse({}).success).toBe(true);
        expect(
            handler.payloadSchema.safeParse({ refundId: REFUND_ID }).success,
        ).toBe(true);
        expect(handler.payloadSchema.safeParse({ refundId: "x" }).success).toBe(
            false,
        );
        expect(
            handler.payloadSchema.safeParse({ amount: "10.00" }).success,
        ).toBe(false);
    });
});
