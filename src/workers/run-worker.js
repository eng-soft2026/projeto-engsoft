import { logger as defaultLogger } from "../lib/logger.js";
import { createJobHandlerRegistry } from "./job-handler-registry.js";
import { jobHandlers } from "./job-handlers.js";
import { createJobProcessor } from "./job-processor.js";
import { createWorkerRunner } from "./worker-runner.js";

const SHUTDOWN_SIGNALS = ["SIGINT", "SIGTERM"];

function createDefaultRunner() {
    const registry = createJobHandlerRegistry(jobHandlers);
    return createWorkerRunner({
        queues: registry.types,
        processor: createJobProcessor({ registry }),
    });
}

export function runWorker({
    runner = createDefaultRunner(),
    processRef = process,
    logger = defaultLogger,
} = {}) {
    async function shutDown(signal) {
        logger.info("Worker stopping", { signal });
        const isDrained = await runner.stop();
        processRef.exit(isDrained ? 0 : 1);
    }

    for (const signal of SHUTDOWN_SIGNALS) {
        processRef.once(signal, () => shutDown(signal));
    }
    return runner.start();
}
