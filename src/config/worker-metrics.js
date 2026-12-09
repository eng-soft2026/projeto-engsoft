const DEFAULT_WORKER_METRICS_HOST = "127.0.0.1";

const MAX_PORT = 65535;

function readPort(value) {
    if (typeof value !== "string" || !/^\d+$/.test(value.trim())) {
        return null;
    }
    const port = Number.parseInt(value, 10);
    return port > 0 && port <= MAX_PORT ? port : null;
}

export function getWorkerMetricsConfig(env = process.env) {
    return Object.freeze({
        host: env.WORKER_METRICS_HOST?.trim() || DEFAULT_WORKER_METRICS_HOST,
        port: readPort(env.WORKER_METRICS_PORT),
    });
}
