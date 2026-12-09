import { describe, expect, it, vi } from "vitest";
import { JOB_TYPES } from "../../src/modules/jobs/job-queues.js";
import { createAnalyticsAggregationHandler } from "../../src/workers/handlers/analytics-aggregation-handler.js";

describe("analytics aggregation handler", () => {
    it("registers an empty payload and aggregates the previous day", async () => {
        const analyticsAggregationService = {
            aggregatePreviousDay: vi.fn(async () => ({ scopes: 1 })),
        };
        const handler = createAnalyticsAggregationHandler({
            analyticsAggregationService,
        });

        expect(handler.type).toBe(JOB_TYPES.ANALYTICS_AGGREGATE);
        expect(handler.payloadSchema.parse({})).toEqual({});
        await handler.handle({});

        expect(
            analyticsAggregationService.aggregatePreviousDay,
        ).toHaveBeenCalledOnce();
    });
});
