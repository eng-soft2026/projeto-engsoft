import {
    buildDeadLetterQueueName,
    buildRetryQueueName,
    JOB_EXCHANGE,
    JOB_EXCHANGE_TYPE,
    JOB_QUEUE_NAMES,
    JOB_RETRY_DELAY_MS,
} from "./job-queues.js";

export function buildQueueDeclarations(queue) {
    return [
        { name: queue, options: { durable: true } },
        {
            name: buildRetryQueueName(queue),
            options: {
                durable: true,
                messageTtl: JOB_RETRY_DELAY_MS,
                deadLetterExchange: JOB_EXCHANGE,
                deadLetterRoutingKey: queue,
            },
        },
        { name: buildDeadLetterQueueName(queue), options: { durable: true } },
    ];
}

export function buildJobTopology(queues = JOB_QUEUE_NAMES) {
    return queues.flatMap(buildQueueDeclarations);
}

export async function assertJobTopology(channel, queues = JOB_QUEUE_NAMES) {
    await channel.assertExchange(JOB_EXCHANGE, JOB_EXCHANGE_TYPE, {
        durable: true,
    });
    for (const { name, options } of buildJobTopology(queues)) {
        await channel.assertQueue(name, options);
        await channel.bindQueue(name, JOB_EXCHANGE, name);
    }
}
