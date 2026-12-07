import { describe, expect, it, vi } from "vitest";
import {
    JOB_EXCHANGE,
    JOB_QUEUE_NAMES,
    JOB_RETRY_DELAY_MS,
    JOB_TYPES,
} from "../../../src/modules/jobs/job-queues.js";
import {
    assertJobTopology,
    buildJobTopology,
} from "../../../src/modules/jobs/topology.js";

function createFakeChannel() {
    return {
        assertExchange: vi.fn(async () => ({})),
        assertQueue: vi.fn(async () => ({})),
        bindQueue: vi.fn(async () => ({})),
    };
}

describe("job queues (doc 24)", () => {
    it("lists the seven queues of doc 24", () => {
        expect(JOB_QUEUE_NAMES).toEqual([
            "email.send",
            "notifications.dispatch",
            "refund.process",
            "reservation.expiration",
            "checkin.reminder",
            "analytics.aggregate",
            "media.cleanup",
        ]);
        expect(Object.isFrozen(JOB_TYPES)).toBe(true);
        expect(Object.isFrozen(JOB_QUEUE_NAMES)).toBe(true);
    });

    it("waits 30 minutes before a retry", () => {
        expect(JOB_RETRY_DELAY_MS).toBe(1_800_000);
    });
});

describe("buildJobTopology", () => {
    it("declares the queue, its retry queue and its dead letter queue", () => {
        expect(buildJobTopology(["email.send"])).toEqual([
            { name: "email.send", options: { durable: true } },
            {
                name: "email.send.retry",
                options: {
                    durable: true,
                    messageTtl: 1_800_000,
                    deadLetterExchange: "app.events",
                    deadLetterRoutingKey: "email.send",
                },
            },
            { name: "email.send.dlq", options: { durable: true } },
        ]);
    });

    it("declares three queues for each of the seven jobs", () => {
        const names = buildJobTopology().map(({ name }) => name);

        expect(names).toHaveLength(21);
        expect(new Set(names).size).toBe(21);
        for (const queue of JOB_QUEUE_NAMES) {
            expect(names).toEqual(
                expect.arrayContaining([
                    queue,
                    `${queue}.retry`,
                    `${queue}.dlq`,
                ]),
            );
        }
    });

    it("sends every retry queue back to its own queue", () => {
        for (const { name, options } of buildJobTopology()) {
            if (!name.endsWith(".retry")) {
                expect(options).toEqual({ durable: true });
                continue;
            }
            expect(options.deadLetterExchange).toBe(JOB_EXCHANGE);
            expect(options.deadLetterRoutingKey).toBe(
                name.slice(0, -".retry".length),
            );
        }
    });
});

describe("assertJobTopology", () => {
    it("declares a durable direct exchange and binds each queue by its name", async () => {
        const channel = createFakeChannel();

        await assertJobTopology(channel);

        expect(channel.assertExchange).toHaveBeenCalledWith(
            "app.events",
            "direct",
            { durable: true },
        );
        expect(channel.assertQueue).toHaveBeenCalledTimes(21);
        expect(channel.bindQueue).toHaveBeenCalledTimes(21);
        for (const { name, options } of buildJobTopology()) {
            expect(channel.assertQueue).toHaveBeenCalledWith(name, options);
            expect(channel.bindQueue).toHaveBeenCalledWith(
                name,
                "app.events",
                name,
            );
        }
    });

    it("declares the exchange before any queue", async () => {
        const channel = createFakeChannel();

        await assertJobTopology(channel, ["media.cleanup"]);

        expect(channel.assertExchange.mock.invocationCallOrder[0]).toBeLessThan(
            channel.assertQueue.mock.invocationCallOrder[0],
        );
    });

    it("makes the same declarations when run again", async () => {
        const channel = createFakeChannel();

        await assertJobTopology(channel);
        const firstQueues = channel.assertQueue.mock.calls.slice();
        channel.assertQueue.mockClear();
        await assertJobTopology(channel);

        expect(channel.assertQueue.mock.calls).toEqual(firstQueues);
    });

    it("stops when the broker refuses a declaration", async () => {
        const channel = createFakeChannel();
        channel.assertQueue.mockRejectedValueOnce(
            new Error("PRECONDITION_FAILED"),
        );

        await expect(assertJobTopology(channel)).rejects.toThrow(
            "PRECONDITION_FAILED",
        );
        expect(channel.bindQueue).not.toHaveBeenCalled();
    });
});
