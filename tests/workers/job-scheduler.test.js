import { describe, expect, it, vi } from "vitest";
import { createJobScheduler } from "../../src/workers/job-scheduler.js";

const TYPE = "reservation.expiration";
const INTERVAL_MS = 60_000;

function buildContext({ shouldPublish, ticks = 1 }) {
    const jobPublisher = { publish: vi.fn(async () => {}) };
    const logger = { error: vi.fn() };
    const sleep = vi.fn(async () => {
        if (sleep.mock.calls.length >= ticks) {
            scheduler.stop();
        }
    });
    const scheduler = createJobScheduler({
        schedules: [{ type: TYPE, intervalMs: INTERVAL_MS, shouldPublish }],
        jobPublisher,
        sleep,
        logger,
    });
    return { scheduler, jobPublisher, logger, sleep };
}

describe("createJobScheduler", () => {
    it("publishes only in the ticks that have work", async () => {
        const shouldPublish = vi
            .fn()
            .mockResolvedValueOnce(true)
            .mockResolvedValueOnce(false)
            .mockResolvedValueOnce(true);
        const context = buildContext({ shouldPublish, ticks: 3 });

        await context.scheduler.start();

        expect(shouldPublish).toHaveBeenCalledTimes(3);
        expect(context.jobPublisher.publish.mock.calls).toEqual([
            [TYPE, {}],
            [TYPE, {}],
        ]);
        expect(context.sleep).toHaveBeenCalledWith(
            INTERVAL_MS,
            expect.any(AbortSignal),
        );
    });

    it("keeps running after a failed tick", async () => {
        const shouldPublish = vi
            .fn()
            .mockRejectedValueOnce(new Error("MySQL down"))
            .mockResolvedValue(true);
        const context = buildContext({ shouldPublish, ticks: 2 });

        await context.scheduler.start();

        expect(context.logger.error).toHaveBeenCalledWith(
            "Scheduled job not published",
            expect.objectContaining({ type: TYPE }),
        );
        expect(context.jobPublisher.publish).toHaveBeenCalledTimes(1);
    });

    it("does nothing when it was stopped before starting", async () => {
        const shouldPublish = vi.fn(async () => true);
        const context = buildContext({ shouldPublish });

        context.scheduler.stop();
        await context.scheduler.start();

        expect(shouldPublish).not.toHaveBeenCalled();
    });
});
