import { z } from "zod";
import { JOB_TYPES } from "../../modules/jobs/job-queues.js";
import { refundService as defaultRefundService } from "../../services/refund-service.js";

export function createRefundHandler({
    refundService = defaultRefundService,
} = {}) {
    return Object.freeze({
        type: JOB_TYPES.REFUND_PROCESS,
        payloadSchema: z.object({ refundId: z.uuid().optional() }).strict(),
        async handle({ refundId }, { attempt }) {
            if (!refundId) {
                await refundService.dispatchStaleRefunds();
                return;
            }
            await refundService.processRefund(refundId, { attempt });
        },
    });
}
