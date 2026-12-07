import { z } from "zod";
import { getRabbitMqChannel } from "../../lib/rabbitmq.js";
import { getCurrentRequestId } from "../../lib/request-store.js";
import {
    JOB_EXCHANGE,
    JOB_MAX_ATTEMPTS,
    JOB_QUEUE_NAMES,
} from "./job-queues.js";
import { assertJobTopology } from "./topology.js";

export const JOB_CORRELATION_ID_MAX_LENGTH = 64;

export const jobEnvelopeSchema = z
    .object({
        jobId: z.uuid(),
        type: z.enum(JOB_QUEUE_NAMES),
        payload: z.record(z.string(), z.unknown()),
        attempt: z.number().int().min(1).max(JOB_MAX_ATTEMPTS),
        correlationId: z.string().min(1).max(JOB_CORRELATION_ID_MAX_LENGTH),
        createdAt: z.iso.datetime(),
    })
    .strict();

export function createJobPublisher({
    getChannel = getRabbitMqChannel,
    assertTopology = assertJobTopology,
    getCorrelationId = getCurrentRequestId,
    generateId = () => crypto.randomUUID(),
    clock = () => new Date(),
} = {}) {
    const preparedChannels = new WeakSet();

    async function prepareChannel(channel) {
        if (preparedChannels.has(channel)) {
            return;
        }
        await assertTopology(channel);
        preparedChannels.add(channel);
    }

    function buildEnvelope(type, payload, { attempt = 1 } = {}) {
        return jobEnvelopeSchema.parse({
            jobId: generateId(),
            type,
            payload,
            attempt,
            correlationId: getCorrelationId() ?? generateId(),
            createdAt: clock().toISOString(),
        });
    }

    return Object.freeze({
        buildEnvelope,

        async publish(type, payload, options) {
            const envelope = buildEnvelope(type, payload, options);
            const channel = await getChannel();
            await prepareChannel(channel);
            channel.publish(
                JOB_EXCHANGE,
                envelope.type,
                Buffer.from(JSON.stringify(envelope)),
                {
                    persistent: true,
                    contentType: "application/json",
                    messageId: envelope.jobId,
                    correlationId: envelope.correlationId,
                    type: envelope.type,
                },
            );
            await channel.waitForConfirms();
            return envelope;
        },
    });
}

export const jobPublisher = createJobPublisher();
