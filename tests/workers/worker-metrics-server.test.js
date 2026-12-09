import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { createWorkerMetricsServer } from "../../src/workers/worker-metrics-server.js";

const CONTENT_TYPE = "text/plain; version=0.0.4; charset=utf-8";

function createFakeHttpServer({ listenError } = {}) {
    const instance = Object.assign(new EventEmitter(), {
        handler: null,
        listen: vi.fn((port, host, onListening) => {
            if (listenError) {
                instance.emit("error", listenError);
                return;
            }
            onListening();
        }),
        close: vi.fn((onClosed) => onClosed()),
    });
    const createHttpServer = vi.fn((handler) => {
        instance.handler = handler;
        return instance;
    });
    return { instance, createHttpServer };
}

function createFakeResponse() {
    const response = {
        writeHead: vi.fn(() => response),
        end: vi.fn(),
    };
    return response;
}

function buildContext({ port = 9464, render, listenError } = {}) {
    const metrics = {
        contentType: CONTENT_TYPE,
        render:
            render ?? vi.fn(async () => "hotel_booking_job_attempts_total 1"),
    };
    const logger = { info: vi.fn(), error: vi.fn() };
    const { instance, createHttpServer } = createFakeHttpServer({
        listenError,
    });
    const server = createWorkerMetricsServer({
        metrics,
        config: { host: "127.0.0.1", port },
        createHttpServer,
        logger,
    });
    return { server, instance, createHttpServer, logger };
}

describe("createWorkerMetricsServer", () => {
    it("does not listen without a configured port", async () => {
        const context = buildContext({ port: null });

        expect(await context.server.start()).toBe(false);
        expect(context.createHttpServer).not.toHaveBeenCalled();
        await context.server.stop();
    });

    it("listens on the configured host and port and closes on stop", async () => {
        const context = buildContext();

        expect(await context.server.start()).toBe(true);
        expect(context.instance.listen).toHaveBeenCalledWith(
            9464,
            "127.0.0.1",
            expect.any(Function),
        );

        await context.server.stop();

        expect(context.instance.close).toHaveBeenCalledTimes(1);
    });

    it("serves the worker registry on GET /metrics", async () => {
        const context = buildContext();
        await context.server.start();
        const response = createFakeResponse();

        await context.instance.handler(
            { method: "GET", url: "/metrics" },
            response,
        );

        expect(response.writeHead).toHaveBeenCalledWith(200, {
            "Content-Type": CONTENT_TYPE,
        });
        expect(response.end).toHaveBeenCalledWith(
            "hotel_booking_job_attempts_total 1",
        );
    });

    it.each([
        ["POST", "/metrics"],
        ["GET", "/"],
    ])("answers 404 to %s %s", async (method, url) => {
        const context = buildContext();
        await context.server.start();
        const response = createFakeResponse();

        await context.instance.handler({ method, url }, response);

        expect(response.writeHead).toHaveBeenCalledWith(404);
    });

    it("answers 500 and logs when the registry cannot render", async () => {
        const context = buildContext({
            render: vi.fn(async () => {
                throw new Error("render failed");
            }),
        });
        await context.server.start();
        const response = createFakeResponse();

        await context.instance.handler(
            { method: "GET", url: "/metrics" },
            response,
        );

        expect(response.writeHead).toHaveBeenCalledWith(500);
        expect(context.logger.error).toHaveBeenCalledWith(
            "Worker metrics not rendered",
            expect.any(Object),
        );
    });

    it("keeps the worker running when the port cannot be bound", async () => {
        const context = buildContext({
            listenError: new Error("EADDRINUSE"),
        });

        expect(await context.server.start()).toBe(false);
        expect(context.logger.error).toHaveBeenCalledWith(
            "Worker metrics server not started",
            expect.objectContaining({ port: 9464 }),
        );
        await context.server.stop();
        expect(context.instance.close).not.toHaveBeenCalled();
    });
});
