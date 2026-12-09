import { withRequestLogging } from "../../../../lib/request-logging.js";
import { jsonError, jsonSuccess } from "../../../../lib/route-response.js";
import { paymentWebhookService } from "../../../../services/payment-webhook-service.js";

const SIGNATURE_HEADER = "stripe-signature";

export const POST = withRequestLogging(
    "/api/payments/webhook",
    async (request) => {
        try {
            const rawBody = await request.text();
            await paymentWebhookService.processWebhook(
                rawBody,
                request.headers.get(SIGNATURE_HEADER),
            );
            return jsonSuccess({ received: true });
        } catch (error) {
            return jsonError(error, request);
        }
    },
);
