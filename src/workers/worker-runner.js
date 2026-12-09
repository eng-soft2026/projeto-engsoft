import { setTimeout as setTimer } from "node:timers/promises";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { closeRabbitMq, getRabbitMqChannel } from "../lib/rabbitmq.js";
import { assertJobTopology } from "../modules/jobs/topology.js";

export const RECONNECT_INITIAL_DELAY_MS = 1000;

export const RECONNECT_MAX_DELAY_MS = 30 * 1000;

export const REQUEUE_DELAY_MS = 5 * 1000;

export const SHUTDOWN_TIMEOUT_MS = 30 * 1000;

const PREFETCH_PER_QUEUE = 1;

export async function sleepUntilAborted(delayMs, signal) {
    try {
        await setTimer(delayMs, undefined, { signal });
    } catch (error) {
        if (!signal.aborted) {
            throw error;
        }
    }
}

export function createWorkerRunner({
    queues,
    processor,
    getChannel = getRabbitMqChannel,
    assertTopology = assertJobTopology,
    closeConnection = closeRabbitMq,
    sleep = sleepUntilAborted,
    logger = defaultLogger,
}) {
    const stopController = new AbortController();
    const inFlight = new Set();
    let consumers = [];
    let connecting = null;
    let stopping = null;

    function isStopping() {
        return stopController.signal.aborted;
    }

    async function closeQuietly() {
        try {
            await closeConnection();
        } catch (error) {
            logger.warn("RabbitMQ close failed", {
                error: serializeError(error),
            });
        }
    }

    async function requeue(channel, message) {
        await sleep(REQUEUE_DELAY_MS, stopController.signal);
        try {
            channel.nack(message);
        } catch (error) {
            logger.warn("Job requeue left to the broker", {
                error: serializeError(error),
            });
        }
    }

    async function runMessage(channel, queue, message) {
        try {
            await processor.process(channel, queue, message);
        } catch (error) {
            logger.error("Job processing interrupted", {
                queue,
                error: serializeError(error),
            });
            await requeue(channel, message);
        }
    }

    function handleDelivery(channel, queue, message) {
        if (isStopping()) {
            return;
        }
        if (!message) {
            logger.warn("Worker consumer cancelled by the broker", { queue });
            closeQuietly();
            return;
        }
        const task = runMessage(channel, queue, message).finally(() =>
            inFlight.delete(task),
        );
        inFlight.add(task);
    }

    async function consumeFrom(channel) {
        let isClosed = false;
        channel.once("close", () => {
            isClosed = true;
            reconnect();
        });
        await assertTopology(channel);
        await channel.prefetch(PREFETCH_PER_QUEUE);
        consumers = [];
        for (const queue of queues) {
            const { consumerTag } = await channel.consume(queue, (message) =>
                handleDelivery(channel, queue, message),
            );
            consumers.push({ channel, consumerTag });
        }
        if (isClosed) {
            throw new Error("RabbitMQ channel closed while starting");
        }
    }

    async function connectWithBackoff() {
        let delayMs = RECONNECT_INITIAL_DELAY_MS;
        while (!isStopping()) {
            try {
                await Promise.all(inFlight);
                await consumeFrom(await getChannel());
                logger.info("Worker consuming", { queues });
                return;
            } catch (error) {
                logger.error("Worker connection failed", {
                    delayMs,
                    error: serializeError(error),
                });
                await closeQuietly();
                await sleep(delayMs, stopController.signal);
                delayMs = Math.min(delayMs * 2, RECONNECT_MAX_DELAY_MS);
            }
        }
    }

    function connect() {
        connecting ??= connectWithBackoff().finally(() => {
            connecting = null;
        });
        return connecting;
    }

    function reconnect() {
        if (isStopping() || connecting) {
            return;
        }
        logger.warn("Worker lost the RabbitMQ channel");
        connect();
    }

    async function cancelConsumers() {
        await Promise.allSettled(
            consumers.map(async ({ channel, consumerTag }) =>
                channel.cancel(consumerTag),
            ),
        );
    }

    async function waitForWork() {
        const timeoutController = new AbortController();
        const isDrained = await Promise.race([
            Promise.all([cancelConsumers(), connecting, ...inFlight]).then(
                () => true,
            ),
            sleep(SHUTDOWN_TIMEOUT_MS, timeoutController.signal).then(
                () => false,
            ),
        ]);
        timeoutController.abort();
        return isDrained;
    }

    async function shutDown() {
        stopController.abort();
        const isDrained = await waitForWork();
        if (!isDrained) {
            logger.warn("Worker stopped before finishing its jobs", {
                pendingJobs: inFlight.size,
            });
        }
        await closeQuietly();
        return isDrained;
    }

    return Object.freeze({
        start() {
            if (queues.length === 0) {
                logger.warn("Worker has no job handlers registered");
            }
            return connect();
        },

        stop() {
            stopping ??= shutDown();
            return stopping;
        },
    });
}
