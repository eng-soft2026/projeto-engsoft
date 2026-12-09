import { getPrisma } from "../../lib/prisma.js";
import { getRabbitMqChannel } from "../../lib/rabbitmq.js";
import { getRedis } from "../../lib/redis.js";

export async function checkMysql() {
    await getPrisma().$queryRaw`SELECT 1`;
}

export async function checkRedis() {
    const client = await getRedis();
    await client.ping();
}

export async function checkRabbitMq() {
    await getRabbitMqChannel();
}

export const readinessProbes = Object.freeze({
    mysql: checkMysql,
    redis: checkRedis,
    rabbitmq: checkRabbitMq,
});
