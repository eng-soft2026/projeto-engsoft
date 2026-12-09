import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { jobPublisher as defaultJobPublisher } from "../modules/jobs/job-publisher.js";
import { sleepUntilAborted } from "./worker-runner.js";

export function createJobScheduler({
    schedules,
    jobPublisher = defaultJobPublisher,
    sleep = sleepUntilAborted,
    logger = defaultLogger,
}) {
    const stopController = new AbortController();
    const { signal } = stopController;

    async function publishIfDue({ type, shouldPublish }) {
        try {
            if (await shouldPublish()) {
                await jobPublisher.publish(type, {});
            }
        } catch (error) {
            logger.error("Scheduled job not published", {
                type,
                error: serializeError(error),
            });
        }
    }

    async function runSchedule(schedule) {
        while (!signal.aborted) {
            await publishIfDue(schedule);
            await sleep(schedule.intervalMs, signal);
        }
    }

    return Object.freeze({
        async start() {
            await Promise.all(schedules.map(runSchedule));
        },

        stop() {
            stopController.abort();
        },
    });
}
