import { createServer } from "node:http";
import { getWorkerMetricsConfig } from "../config/worker-metrics.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { appMetrics as defaultMetrics } from "../lib/metrics.js";

export const WORKER_METRICS_PATH = "/metrics";

function isMetricsRequest(request) {
    const { pathname } = new URL(request.url ?? "/", "http://worker");
    return request.method === "GET" && pathname === WORKER_METRICS_PATH;
}

export function createWorkerMetricsServer({
    metrics = defaultMetrics,
    config = getWorkerMetricsConfig(),
    createHttpServer = createServer,
    logger = defaultLogger,
} = {}) {
    let server = null;

    async function handleRequest(request, response) {
        if (!isMetricsRequest(request)) {
            response.writeHead(404).end();
            return;
        }
        try {
            const body = await metrics.render();
            response.writeHead(200, { "Content-Type": metrics.contentType });
            response.end(body);
        } catch (error) {
            logger.error("Worker metrics not rendered", {
                error: serializeError(error),
            });
            response.writeHead(500).end();
        }
    }

    function listen(instance) {
        return new Promise((resolve, reject) => {
            instance.once("error", reject);
            instance.listen(config.port, config.host, () => {
                instance.off("error", reject);
                resolve();
            });
        });
    }

    return Object.freeze({
        async start() {
            if (!config.port) {
                return false;
            }
            const instance = createHttpServer(handleRequest);
            try {
                await listen(instance);
            } catch (error) {
                logger.error("Worker metrics server not started", {
                    port: config.port,
                    error: serializeError(error),
                });
                return false;
            }
            server = instance;
            logger.info("Worker metrics listening", {
                host: config.host,
                port: config.port,
                path: WORKER_METRICS_PATH,
            });
            return true;
        },

        stop() {
            if (!server) {
                return Promise.resolve();
            }
            const instance = server;
            server = null;
            return new Promise((resolve) => {
                instance.close(() => resolve());
            });
        },
    });
}
