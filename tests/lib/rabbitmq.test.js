import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const connect = vi.fn();

vi.mock("amqplib", () => ({
    default: { connect: (...args) => connect(...args) },
}));

function buildFakeConnection() {
    const channel = new EventEmitter();
    const connection = new EventEmitter();
    connection.createConfirmChannel = vi.fn(async () => channel);
    connection.close = vi.fn(async () => {
        connection.emit("close");
    });
    return { connection, channel };
}

describe("getRabbitMqChannel", () => {
    let fake;

    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        delete globalThis.rabbitMqConnection;
        fake = buildFakeConnection();
        connect.mockResolvedValue(fake.connection);
        vi.stubEnv("RABBITMQ_URL", "amqp://guest:guest@localhost:5672");
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        delete globalThis.rabbitMqConnection;
    });

    it("does not connect on import", async () => {
        await import("../../src/lib/rabbitmq.js");

        expect(connect).not.toHaveBeenCalled();
    });

    it("connects with RABBITMQ_URL and opens a confirm channel", async () => {
        const { getRabbitMqChannel } =
            await import("../../src/lib/rabbitmq.js");

        const channel = await getRabbitMqChannel();

        expect(connect).toHaveBeenCalledWith(
            "amqp://guest:guest@localhost:5672",
            { timeout: 5000 },
        );
        expect(fake.connection.createConfirmChannel).toHaveBeenCalledTimes(1);
        expect(channel).toBe(fake.channel);
    });

    it("reuses the same channel on repeated and concurrent calls", async () => {
        const { getRabbitMqChannel } =
            await import("../../src/lib/rabbitmq.js");

        const [first, second] = await Promise.all([
            getRabbitMqChannel(),
            getRabbitMqChannel(),
        ]);
        const third = await getRabbitMqChannel();

        expect(first).toBe(second);
        expect(third).toBe(first);
        expect(connect).toHaveBeenCalledTimes(1);
    });

    it("logs connection and channel errors", async () => {
        const { logger } = await import("../../src/lib/logger.js");
        const errorSpy = vi.spyOn(logger, "error").mockImplementation(() => {});
        const { getRabbitMqChannel } =
            await import("../../src/lib/rabbitmq.js");

        await getRabbitMqChannel();
        fake.connection.emit("error", new Error("socket hang up"));
        fake.channel.emit("error", new Error("PRECONDITION_FAILED"));

        expect(errorSpy).toHaveBeenCalledWith(
            "RabbitMQ connection error",
            expect.objectContaining({ error: expect.any(Object) }),
        );
        expect(errorSpy).toHaveBeenCalledWith(
            "RabbitMQ channel error",
            expect.objectContaining({ error: expect.any(Object) }),
        );
    });

    it("reconnects after the connection closes", async () => {
        const { getRabbitMqChannel } =
            await import("../../src/lib/rabbitmq.js");
        await getRabbitMqChannel();
        const next = buildFakeConnection();
        connect.mockResolvedValue(next.connection);

        fake.connection.emit("close");
        const channel = await getRabbitMqChannel();

        expect(connect).toHaveBeenCalledTimes(2);
        expect(channel).toBe(next.channel);
    });

    it("closes the connection and reconnects after the channel closes", async () => {
        const { getRabbitMqChannel } =
            await import("../../src/lib/rabbitmq.js");
        await getRabbitMqChannel();
        const next = buildFakeConnection();
        connect.mockResolvedValue(next.connection);

        fake.channel.emit("close");
        const channel = await getRabbitMqChannel();

        expect(fake.connection.close).toHaveBeenCalledTimes(1);
        expect(channel).toBe(next.channel);
    });

    it("tries again after a failed connection", async () => {
        connect.mockRejectedValueOnce(new Error("ECONNREFUSED"));
        const { getRabbitMqChannel } =
            await import("../../src/lib/rabbitmq.js");

        await expect(getRabbitMqChannel()).rejects.toThrow("ECONNREFUSED");
        const channel = await getRabbitMqChannel();

        expect(channel).toBe(fake.channel);
        expect(connect).toHaveBeenCalledTimes(2);
    });

    it("rejects when RABBITMQ_URL is missing", async () => {
        vi.stubEnv("RABBITMQ_URL", "");
        const { getRabbitMqChannel } =
            await import("../../src/lib/rabbitmq.js");

        await expect(getRabbitMqChannel()).rejects.toThrow(
            "RABBITMQ_URL is not defined",
        );
    });
});

describe("closeRabbitMq", () => {
    beforeEach(() => {
        vi.resetModules();
        vi.clearAllMocks();
        delete globalThis.rabbitMqConnection;
        vi.stubEnv("RABBITMQ_URL", "amqp://guest:guest@localhost:5672");
    });

    afterEach(() => {
        vi.unstubAllEnvs();
    });

    it("does nothing without an open connection", async () => {
        const { closeRabbitMq } = await import("../../src/lib/rabbitmq.js");

        await expect(closeRabbitMq()).resolves.toBeUndefined();
    });

    it("closes the open connection and opens a new one on the next call", async () => {
        const first = buildFakeConnection();
        const second = buildFakeConnection();
        connect
            .mockResolvedValueOnce(first.connection)
            .mockResolvedValueOnce(second.connection);
        const { closeRabbitMq, getRabbitMqChannel } =
            await import("../../src/lib/rabbitmq.js");

        await getRabbitMqChannel();
        await closeRabbitMq();
        const channel = await getRabbitMqChannel();

        expect(first.connection.close).toHaveBeenCalledTimes(1);
        expect(channel).toBe(second.channel);
    });
});
