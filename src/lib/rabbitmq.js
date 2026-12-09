import amqplib from "amqplib";
import { logger, serializeError } from "./logger.js";

const CONNECTION_TIMEOUT_MS = 5000;

const globalForRabbitMq = globalThis;

function readRabbitMqUrl() {
    const rabbitMqUrl = process.env.RABBITMQ_URL;
    if (!rabbitMqUrl) {
        throw new Error("RABBITMQ_URL is not defined");
    }
    return rabbitMqUrl;
}

function forgetConnection(pending) {
    if (globalForRabbitMq.rabbitMqConnection === pending) {
        delete globalForRabbitMq.rabbitMqConnection;
    }
}

function logRabbitMqError(message) {
    return (error) => {
        logger.error(message, { error: serializeError(error) });
    };
}

async function openConnection(onClosed) {
    const connection = await amqplib.connect(readRabbitMqUrl(), {
        timeout: CONNECTION_TIMEOUT_MS,
    });
    connection.on("error", logRabbitMqError("RabbitMQ connection error"));
    connection.on("close", onClosed);
    const channel = await connection.createConfirmChannel();
    channel.on("error", logRabbitMqError("RabbitMQ channel error"));
    channel.on("close", () => {
        onClosed();
        connection.close().catch(() => {});
    });
    return { connection, channel };
}

function startConnection() {
    const pending = openConnection(() => forgetConnection(pending)).catch(
        (error) => {
            forgetConnection(pending);
            throw error;
        },
    );
    return pending;
}

export async function getRabbitMqChannel() {
    if (!globalForRabbitMq.rabbitMqConnection) {
        globalForRabbitMq.rabbitMqConnection = startConnection();
    }
    const { channel } = await globalForRabbitMq.rabbitMqConnection;
    return channel;
}

export async function closeRabbitMq() {
    const pending = globalForRabbitMq.rabbitMqConnection;
    if (!pending) {
        return;
    }
    delete globalForRabbitMq.rabbitMqConnection;
    const { connection } = await pending;
    await connection.close();
}
