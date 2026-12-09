import { describe, expect, it, vi } from "vitest";
import { createDeadLetterQueueStats } from "../../../src/modules/jobs/dead-letter-queue-stats.js";

const MESSAGE_COUNTS = { "email.send.dlq": 2, "refund.process.dlq": 0 };

function createFakeChannel() {
    return {
        assertQueue: vi.fn(async (name) => ({
            queue: name,
            messageCount: MESSAGE_COUNTS[name],
            consumerCount: 0,
        })),
    };
}

describe("createDeadLetterQueueStats", () => {
    it("reads the depth of each dead-letter queue with the topology options", async () => {
        const channel = createFakeChannel();
        const stats = createDeadLetterQueueStats({
            getChannel: async () => channel,
            queues: ["email.send", "refund.process"],
        });

        const depths = await stats.readDepths();

        expect(depths).toEqual([
            { type: "email.send", count: 2 },
            { type: "refund.process", count: 0 },
        ]);
        expect(channel.assertQueue).toHaveBeenCalledWith("email.send.dlq", {
            durable: true,
        });
        expect(channel.assertQueue).toHaveBeenCalledTimes(2);
    });

    it("propagates a broker failure", async () => {
        const stats = createDeadLetterQueueStats({
            getChannel: async () => {
                throw new Error("broker down");
            },
            queues: ["email.send"],
        });

        await expect(stats.readDepths()).rejects.toThrow("broker down");
    });
});
