import { logger as defaultLogger } from "../lib/logger.js";
import { createJobHandlerRegistry } from "./job-handler-registry.js";
import { jobHandlers } from "./job-handlers.js";
import { createJobProcessor } from "./job-processor.js";
import { createJobScheduler } from "./job-scheduler.js";
import { jobSchedules } from "./job-schedules.js";
import { createWorkerMetricsServer } from "./worker-metrics-server.js";
import { createWorkerRunner } from "./worker-runner.js";

const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"];

function createDefaultRunner() {
    const registry = createJobHandlerRegistry(jobHandlers);
    return createWorkerRunner({
        queues: registry.types,
        processor: createJobProcessor({ registry }),
    });
}

export async function runWorker({
    runner = createDefaultRunner(),
    scheduler = createJobScheduler({ schedules: jobSchedules }),
    metricsServer = createWorkerMetricsServer(),
    processRef = process,
    logger = defaultLogger,
} = {}) {
    async function shutDown(signal) {
        logger.info("Worker stopping", { signal });
        scheduler.stop();
        const isDrained = await runner.stop();
        await metricsServer.stop();
        processRef.exit(isDrained ? 0 : 1);
    }

    for (const signal of SHUTDOWN_SIGNALS) {
        processRef.once(signal, () => shutDown(signal));
    }
    await metricsServer.start();
    await runner.start();
    await scheduler.start();
}
