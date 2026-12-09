import { getRabbitMqChannel } from "../../lib/rabbitmq.js";
import { buildDeadLetterQueueName, JOB_QUEUE_NAMES } from "./job-queues.js";
import { buildQueueDeclarations } from "./topology.js";

function findDeadLetterDeclaration(type) {
    const name = buildDeadLetterQueueName(type);
    return buildQueueDeclarations(type).find(
        (declaration) => declaration.name === name,
    );
}

export function createDeadLetterQueueStats({
    getChannel = getRabbitMqChannel,
    queues = JOB_QUEUE_NAMES,
} = {}) {
    return Object.freeze({
        async readDepths() {
            const channel = await getChannel();
            const depths = [];
            for (const type of queues) {
                const { name, options } = findDeadLetterDeclaration(type);
                const { messageCount } = await channel.assertQueue(
                    name,
                    options,
                );
                depths.push({ type, count: messageCount });
            }
            return depths;
        },
    });
}

export const deadLetterQueueStats = createDeadLetterQueueStats();
