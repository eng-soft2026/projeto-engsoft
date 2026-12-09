import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { createJobHandlerRegistry } from "../../src/workers/job-handler-registry.js";
import { jobHandlers } from "../../src/workers/job-handlers.js";
import { runWorker } from "../../src/workers/run-worker.js";

const getRabbitMqChannel = vi.hoisted(() => vi.fn());

vi.mock("../../src/lib/rabbitmq.js", () => ({
    getRabbitMqChannel,
    closeRabbitMq: vi.fn(async () => {}),
}));

function buildContext(isDrained = true) {
    const processRef = Object.assign(new EventEmitter(), { exit: vi.fn() });
    const runner = {
        start: vi.fn(async () => {}),
        stop: vi.fn(async () => isDrained),
    };
    return { processRef, runner, logger: { info: vi.fn() } };
}

describe("runWorker", () => {
    it("starts the runner", async () => {
        const context = buildContext();

        await runWorker(context);

        expect(context.runner.start).toHaveBeenCalledTimes(1);
        expect(context.runner.stop).not.toHaveBeenCalled();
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
            expect(context.runner.stop).toHaveBeenCalledTimes(1);
        },
    );

    it("consumes the queues of the registered handlers by default", async () => {
        const channel = Object.assign(new EventEmitter(), {
            assertExchange: vi.fn(async () => {}),
            assertQueue: vi.fn(async () => {}),
            bindQueue: vi.fn(async () => {}),
            prefetch: vi.fn(async () => {}),
            consume: vi.fn(async () => ({ consumerTag: "tag" })),
        });
        getRabbitMqChannel.mockResolvedValue(channel);
        const { processRef } = buildContext();

        await runWorker({ processRef });

        expect(channel.consume.mock.calls.map(([queue]) => queue)).toEqual(
            jobHandlers.map(({ type }) => type),
        );
    });

    it("registers only valid handlers", () => {
        expect(() => createJobHandlerRegistry(jobHandlers)).not.toThrow();
    });
});
