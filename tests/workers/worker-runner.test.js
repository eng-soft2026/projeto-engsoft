import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import {
    createWorkerRunner,
    RECONNECT_INITIAL_DELAY_MS,
    RECONNECT_MAX_DELAY_MS,
    REQUEUE_DELAY_MS,
    SHUTDOWN_TIMEOUT_MS,
    sleepUntilAborted,
} from "../../src/workers/worker-runner.js";

const QUEUE = "email.send";
const MESSAGE = { content: Buffer.from("{}"), fields: {} };

function createFakeChannel() {
    const deliveries = new Map();
    return Object.assign(new EventEmitter(), {
        prefetch: vi.fn(async () => {}),
        consume: vi.fn(async (queue, onMessage) => {
            deliveries.set(queue, onMessage);
            return { consumerTag: `tag-${queue}` };
        }),
        cancel: vi.fn(async () => {}),
        nack: vi.fn(),
        deliver: (message) => deliveries.get(QUEUE)(message),
    });
}

function createDeferred() {
    let resolve;
    const promise = new Promise((resolvePromise) => {
        resolve = resolvePromise;
    });
    return { promise, resolve };
}

function waitForNextTick() {
    return new Promise((resolve) => setImmediate(resolve));
}

function sleepUnlessShutdown(delayMs) {
    return delayMs === SHUTDOWN_TIMEOUT_MS
        ? new Promise(() => {})
        : Promise.resolve();
}

function buildContext(overrides = {}) {
    const channel = createFakeChannel();
    const dependencies = {
        queues: [QUEUE],
        processor: { process: vi.fn(async () => {}) },
        getChannel: vi.fn(async () => channel),
        assertTopology: vi.fn(async () => {}),
        closeConnection: vi.fn(async () => {}),
        sleep: vi.fn(sleepUnlessShutdown),
        logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
        ...overrides,
    };
    return {
        ...dependencies,
        channel,
        runner: createWorkerRunner(dependencies),
    };
}

describe("createWorkerRunner", () => {
    it("declares the topology and consumes one message at a time per queue", async () => {
        const context = buildContext({ queues: [QUEUE, "media.cleanup"] });

        await context.runner.start();

        expect(context.assertTopology).toHaveBeenCalledWith(context.channel);
        expect(context.channel.prefetch).toHaveBeenCalledWith(1);
        expect(
            context.channel.consume.mock.calls.map(([queue]) => queue),
        ).toEqual([QUEUE, "media.cleanup"]);
    });

    it("hands each message to the processor with its queue", async () => {
        const context = buildContext();
        await context.runner.start();

        context.channel.deliver(MESSAGE);

        expect(context.processor.process).toHaveBeenCalledWith(
            context.channel,
            QUEUE,
            MESSAGE,
        );
    });

    it("warns when no handler is registered", async () => {
        const context = buildContext({ queues: [] });

        await context.runner.start();

        expect(context.channel.consume).not.toHaveBeenCalled();
        expect(context.logger.warn).toHaveBeenCalledWith(
            "Worker has no job handlers registered",
        );
    });

    it("requeues the message after a delay when the processing is interrupted", async () => {
        const context = buildContext({
            processor: {
                process: vi.fn().mockRejectedValue(new Error("MySQL down")),
            },
        });
        await context.runner.start();

        context.channel.deliver(MESSAGE);

        await vi.waitFor(() =>
            expect(context.channel.nack).toHaveBeenCalledWith(MESSAGE),
        );
        expect(context.sleep).toHaveBeenCalledWith(
            REQUEUE_DELAY_MS,
            expect.any(AbortSignal),
        );
    });

    it("survives a requeue on a closed channel", async () => {
        const context = buildContext({
            processor: {
                process: vi.fn().mockRejectedValue(new Error("MySQL down")),
            },
        });
        context.channel.nack.mockImplementation(() => {
            throw new Error("Channel closed");
        });
        await context.runner.start();

        context.channel.deliver(MESSAGE);

        await vi.waitFor(() =>
            expect(context.logger.warn).toHaveBeenCalledWith(
                "Job requeue left to the broker",
                expect.any(Object),
            ),
        );
    });

    it("retries the connection with a growing and limited delay", async () => {
        const channel = createFakeChannel();
        const getChannel = vi.fn(async () => channel);
        for (let failure = 0; failure < 7; failure += 1) {
            getChannel.mockRejectedValueOnce(new Error("ECONNREFUSED"));
        }
        const context = buildContext({
            getChannel,
            sleep: vi.fn(async () => {}),
        });

        await context.runner.start();

        const delays = context.sleep.mock.calls.map(([delayMs]) => delayMs);
        expect(delays).toEqual([
            RECONNECT_INITIAL_DELAY_MS,
            2000,
            4000,
            8000,
            16000,
            RECONNECT_MAX_DELAY_MS,
            RECONNECT_MAX_DELAY_MS,
        ]);
        expect(channel.consume).toHaveBeenCalledTimes(1);
    });

    it("consumes again from a new channel after losing the current one", async () => {
        const next = createFakeChannel();
        const context = buildContext();
        await context.runner.start();
        context.getChannel.mockResolvedValue(next);

        context.channel.emit("close");

        await vi.waitFor(() => expect(next.consume).toHaveBeenCalledTimes(1));
    });

    it("waits for the running job before consuming from a new channel", async () => {
        const job = createDeferred();
        const next = createFakeChannel();
        const context = buildContext({
            processor: { process: vi.fn(() => job.promise) },
        });
        await context.runner.start();
        context.channel.deliver(MESSAGE);
        context.getChannel.mockResolvedValue(next);

        context.channel.emit("close");
        await waitForNextTick();
        expect(next.consume).not.toHaveBeenCalled();
        job.resolve();

        await vi.waitFor(() => expect(next.consume).toHaveBeenCalledTimes(1));
    });

    it("starts over when the channel closes while starting", async () => {
        const next = createFakeChannel();
        const context = buildContext();
        context.channel.consume.mockImplementation(async () => {
            context.channel.emit("close");
            return { consumerTag: "tag" };
        });
        context.getChannel
            .mockResolvedValueOnce(context.channel)
            .mockResolvedValue(next);

        await context.runner.start();

        expect(next.consume).toHaveBeenCalledTimes(1);
        expect(context.getChannel).toHaveBeenCalledTimes(2);
    });

    it("closes the connection when the broker cancels the consumer", async () => {
        const context = buildContext();
        await context.runner.start();

        context.channel.deliver(null);

        expect(context.closeConnection).toHaveBeenCalledTimes(1);
        expect(context.processor.process).not.toHaveBeenCalled();
    });

    it("waits for the running job before closing the connection", async () => {
        const job = createDeferred();
        const context = buildContext({
            processor: { process: vi.fn(() => job.promise) },
        });
        await context.runner.start();
        context.channel.deliver(MESSAGE);

        const stopped = context.runner.stop();
        context.channel.deliver(MESSAGE);
        await waitForNextTick();
        expect(context.channel.cancel).toHaveBeenCalledWith(`tag-${QUEUE}`);
        expect(context.closeConnection).not.toHaveBeenCalled();
        job.resolve();

        await expect(stopped).resolves.toBe(true);
        expect(context.processor.process).toHaveBeenCalledTimes(1);
        expect(context.closeConnection).toHaveBeenCalledTimes(1);
    });

    it("gives up on a job that outlives the shutdown timeout", async () => {
        const context = buildContext({
            processor: { process: vi.fn(() => new Promise(() => {})) },
            sleep: vi.fn(async () => {}),
        });
        await context.runner.start();
        context.channel.deliver(MESSAGE);

        await expect(context.runner.stop()).resolves.toBe(false);

        expect(context.logger.warn).toHaveBeenCalledWith(
            "Worker stopped before finishing its jobs",
            { pendingJobs: 1 },
        );
        expect(context.closeConnection).toHaveBeenCalledTimes(1);
    });

    it("stops only once and does not reconnect afterwards", async () => {
        const context = buildContext();
        context.closeConnection.mockRejectedValue(new Error("already closed"));
        await context.runner.start();

        await Promise.all([context.runner.stop(), context.runner.stop()]);
        context.channel.emit("close");

        expect(context.closeConnection).toHaveBeenCalledTimes(1);
        expect(context.getChannel).toHaveBeenCalledTimes(1);
    });

    it("stops while it is still trying to connect", async () => {
        const context = buildContext({
            getChannel: vi.fn().mockRejectedValue(new Error("ECONNREFUSED")),
            sleep: sleepUntilAborted,
        });
        const started = context.runner.start();
        await waitForNextTick();

        await expect(context.runner.stop()).resolves.toBe(true);
        await started;

        expect(context.getChannel).toHaveBeenCalledTimes(1);
    });
});

describe("sleepUntilAborted", () => {
    it("resolves after the delay", async () => {
        const { signal } = new AbortController();

        await expect(sleepUntilAborted(1, signal)).resolves.toBeUndefined();
    });

    it("resolves at once when aborted", async () => {
        const controller = new AbortController();
        const sleeping = sleepUntilAborted(60_000, controller.signal);

        controller.abort();

        await expect(sleeping).resolves.toBeUndefined();
    });
});
