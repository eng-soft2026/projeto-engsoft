import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { createJobHandlerRegistry } from "../../src/workers/job-handler-registry.js";
import { jobHandlers } from "../../src/workers/job-handlers.js";
import { jobSchedules } from "../../src/workers/job-schedules.js";
import { runWorker } from "../../src/workers/run-worker.js";

const {
    getRabbitMqChannel,
    hasOverdueReservations,
    shouldAggregatePreviousDay,
    hasPendingReminders,
    isMediaCleanupEnabled,
    hasStaleRequestedRefunds,
} = vi.hoisted(() => ({
    getRabbitMqChannel: vi.fn(),
    hasOverdueReservations: vi.fn(async () => false),
    shouldAggregatePreviousDay: vi.fn(async () => false),
    hasPendingReminders: vi.fn(async () => false),
    isMediaCleanupEnabled: vi.fn(() => false),
    hasStaleRequestedRefunds: vi.fn(async () => false),
}));

vi.mock("../../src/lib/rabbitmq.js", () => ({
    getRabbitMqChannel,
    closeRabbitMq: vi.fn(async () => {}),
}));

vi.mock("../../src/services/reservation-expiration-service.js", () => ({
    reservationExpirationService: { hasOverdueReservations },
}));

vi.mock("../../src/services/analytics-aggregation-service.js", () => ({
    analyticsAggregationService: { shouldAggregatePreviousDay },
}));

vi.mock("../../src/services/checkin-reminder-service.js", () => ({
    checkInReminderService: { hasPendingReminders },
}));

vi.mock("../../src/services/media-cleanup-service.js", () => ({
    mediaCleanupService: { isEnabled: isMediaCleanupEnabled },
}));

vi.mock("../../src/services/refund-service.js", async (importOriginal) => ({
    ...(await importOriginal()),
    refundService: { hasStaleRequestedRefunds },
}));

function buildContext(isDrained = true) {
    const processRef = Object.assign(new EventEmitter(), { exit: vi.fn() });
    const runner = {
        start: vi.fn(async () => {}),
        stop: vi.fn(async () => isDrained),
    };
    const scheduler = { start: vi.fn(async () => {}), stop: vi.fn() };
    const metricsServer = {
        start: vi.fn(async () => true),
        stop: vi.fn(async () => {}),
    };
    return {
        processRef,
        runner,
        scheduler,
        metricsServer,
        logger: { info: vi.fn() },
    };
}

describe("runWorker", () => {
    it("starts the runner and then the scheduler", async () => {
        const context = buildContext();

        await runWorker(context);

        expect(context.runner.start).toHaveBeenCalledTimes(1);
        expect(context.scheduler.start).toHaveBeenCalledTimes(1);
        expect(context.runner.start.mock.invocationCallOrder[0]).toBeLessThan(
            context.scheduler.start.mock.invocationCallOrder[0],
        );
        expect(context.runner.stop).not.toHaveBeenCalled();
        expect(context.metricsServer.start).toHaveBeenCalledTimes(1);
        expect(context.metricsServer.stop).not.toHaveBeenCalled();
    });

    it.each([
        ["SIGTERM", true, 0],
        ["SIGINT", true, 0],
        ["SIGTERM", false, 1],
    ])(
        "stops on %s (drained: %s) and exits with %i",
        async (signal, isDrained, exitCode) => {
            const context = buildContext(isDrained);
            await runWorker(context);

            context.processRef.emit(signal);

            await vi.waitFor(() =>
                expect(context.processRef.exit).toHaveBeenCalledWith(exitCode),
            );
            expect(context.scheduler.stop).toHaveBeenCalledTimes(1);
            expect(context.runner.stop).toHaveBeenCalledTimes(1);
            expect(context.metricsServer.stop).toHaveBeenCalledTimes(1);
        },
    );

    it("consumes the registered queues and checks the schedules by default", async () => {
        const channel = Object.assign(new EventEmitter(), {
            assertExchange: vi.fn(async () => {}),
            assertQueue: vi.fn(async () => {}),
            bindQueue: vi.fn(async () => {}),
            prefetch: vi.fn(async () => {}),
            consume: vi.fn(async () => ({ consumerTag: "tag" })),
            cancel: vi.fn(async () => {}),
        });
        getRabbitMqChannel.mockResolvedValue(channel);
        const { processRef } = buildContext();

        const running = runWorker({ processRef });
        await vi.waitFor(() =>
            expect(hasOverdueReservations).toHaveBeenCalledTimes(1),
        );
        processRef.emit("SIGTERM");
        await running;

        expect(channel.consume.mock.calls.map(([queue]) => queue)).toEqual([
            "reservation.expiration",
            "email.send",
            "analytics.aggregate",
            "notifications.dispatch",
            "checkin.reminder",
            "media.cleanup",
            "refund.process",
        ]);
        await vi.waitFor(() => expect(processRef.exit).toHaveBeenCalledWith(0));
    });

    it("registers only valid handlers and schedules jobs that have one", () => {
        const registry = createJobHandlerRegistry(jobHandlers);

        for (const { type } of jobSchedules) {
            expect(registry.types).toContain(type);
        }

        expect(
            jobSchedules.find(({ type }) => type === "analytics.aggregate")
                .intervalMs,
        ).toBe(24 * 60 * 60 * 1000);
        expect(
            jobSchedules.find(({ type }) => type === "checkin.reminder")
                .intervalMs,
        ).toBe(15 * 60 * 1000);
        expect(
            jobSchedules.find(({ type }) => type === "media.cleanup")
                .intervalMs,
        ).toBe(24 * 60 * 60 * 1000);
        expect(
            jobSchedules.find(({ type }) => type === "refund.process")
                .intervalMs,
        ).toBe(5 * 60 * 1000);
    });
});
