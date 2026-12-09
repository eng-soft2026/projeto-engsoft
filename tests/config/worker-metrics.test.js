import { describe, expect, it } from "vitest";
import { getWorkerMetricsConfig } from "../../src/config/worker-metrics.js";

describe("getWorkerMetricsConfig", () => {
    it("is disabled and bound to the loopback by default", () => {
        expect(getWorkerMetricsConfig({})).toEqual({
            host: "127.0.0.1",
            port: null,
        });
    });

    it("reads the host and port", () => {
        expect(
            getWorkerMetricsConfig({
                WORKER_METRICS_HOST: "0.0.0.0",
                WORKER_METRICS_PORT: "9464",
            }),
        ).toEqual({ host: "0.0.0.0", port: 9464 });
    });

    it.each(["", "abc", "0", "70000", "-1", "94.6"])(
        "ignores the invalid port %j",
        (value) => {
            expect(
                getWorkerMetricsConfig({ WORKER_METRICS_PORT: value }).port,
            ).toBeNull();
        },
    );
});
