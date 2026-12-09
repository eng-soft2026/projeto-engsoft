import { JOB_EXCHANGE } from "./job-queues.js";

export async function publishJobMessage(channel, routingKey, envelope) {
    channel.publish(
        JOB_EXCHANGE,
        routingKey,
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
}

export async function publishRawMessage(channel, routingKey, content) {
    channel.publish(JOB_EXCHANGE, routingKey, content, { persistent: true });
    await channel.waitForConfirms();
}
