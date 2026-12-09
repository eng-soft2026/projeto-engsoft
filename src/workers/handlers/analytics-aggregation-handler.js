import { z } from "zod";
import { JOB_TYPES } from "../../modules/jobs/job-queues.js";
import { analyticsAggregationService as defaultService } from "../../services/analytics-aggregation-service.js";

export function createAnalyticsAggregationHandler({
    analyticsAggregationService = defaultService,
} = {}) {
    return Object.freeze({
        type: JOB_TYPES.ANALYTICS_AGGREGATE,
        payloadSchema: z.object({}).strict(),
        async handle() {
            await analyticsAggregationService.aggregatePreviousDay();
        },
    });
}
