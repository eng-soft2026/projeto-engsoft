import { describe, expect, it, vi } from "vitest";
import {
    createJobPublisher,
    jobEnvelopeSchema,
} from "../../../src/modules/jobs/job-publisher.js";
import { createFakeClock } from "../../helpers/factories/fake-clock.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const GENERATED_CORRELATION_ID = "22222222-2222-4222-8222-222222222222";
const REQUEST_ID = "req-publisher";
const CLOCK_START = "2026-12-07T12:00:00.000Z";

function createFakeChannel() {
    return {
        publish: vi.fn(() => true),
        waitForConfirms: vi.fn(async () => {}),
    };
}

function createSequentialIds(...ids) {
    const queue = [...ids];
    return vi.fn(() => queue.shift());
}

function buildPublisher(overrides = {}) {
    const channel = overrides.channel ?? createFakeChannel();
    const assertTopology = overrides.assertTopology ?? vi.fn(async () => {});
    const publisher = createJobPublisher({
        getChannel: overrides.getChannel ?? vi.fn(async () => channel),
        assertTopology,
        getCorrelationId: overrides.getCorrelationId ?? (() => REQUEST_ID),
        generateId:
            overrides.generateId ??
            createSequentialIds(JOB_ID, GENERATED_CORRELATION_ID),
        clock: createFakeClock(CLOCK_START).now,
    });
    return { publisher, channel, assertTopology };
}

function readPublishedEnvelope(channel) {
    const [, , content] = channel.publish.mock.calls[0];
    return JSON.parse(content.toString("utf8"));
}

describe("createJobPublisher", () => {
    it("publishes a persistent JSON envelope to app.events with the job type as routing key", async () => {
        const { publisher, channel } = buildPublisher();

        const envelope = await publisher.publish("email.send", {
            template: "WELCOME",
        });

        expect(envelope).toEqual({
            jobId: JOB_ID,
            type: "email.send",
            payload: { template: "WELCOME" },
            attempt: 1,
            correlationId: REQUEST_ID,
            createdAt: CLOCK_START,
        });
        expect(channel.publish).toHaveBeenCalledWith(
            "app.events",
            "email.send",
            expect.any(Buffer),
            {
                persistent: true,
                contentType: "application/json",
                messageId: JOB_ID,
                correlationId: REQUEST_ID,
                type: "email.send",
            },
        );
        expect(readPublishedEnvelope(channel)).toEqual(envelope);
        expect(channel.waitForConfirms).toHaveBeenCalledTimes(1);
    });

    it("keeps the given job id instead of generating one", async () => {
        const givenJobId = "33333333-3333-4333-8333-333333333333";
        const { publisher, channel } = buildPublisher();

        const envelope = await publisher.publish(
            "email.send",
            {},
            { jobId: givenJobId },
        );

        expect(envelope.jobId).toBe(givenJobId);
        expect(readPublishedEnvelope(channel).jobId).toBe(givenJobId);
    });

    it("generates a correlation id when published outside a request", async () => {
        const { publisher } = buildPublisher({ getCorrelationId: () => null });

        const envelope = await publisher.publish("media.cleanup", {});

        expect(envelope.correlationId).toBe(GENERATED_CORRELATION_ID);
    });

    it("keeps the given attempt", async () => {
        const { publisher } = buildPublisher();

        const envelope = await publisher.publish(
            "refund.process",
            { refundId: "refund-1" },
            { attempt: 2 },
        );

        expect(envelope.attempt).toBe(2);
    });

    it("declares the topology once per channel", async () => {
        const { publisher, channel, assertTopology } = buildPublisher({
            generateId: vi.fn(() => crypto.randomUUID()),
        });

        await publisher.publish("email.send", {});
        await publisher.publish("checkin.reminder", {});

        expect(assertTopology).toHaveBeenCalledTimes(1);
        expect(assertTopology).toHaveBeenCalledWith(channel);
        expect(channel.publish).toHaveBeenCalledTimes(2);
    });

    it("declares the topology again on a new channel", async () => {
        const channels = [createFakeChannel(), createFakeChannel()];
        const { publisher, assertTopology } = buildPublisher({
            getChannel: vi.fn(async () => channels.shift()),
            generateId: vi.fn(() => crypto.randomUUID()),
        });

        await publisher.publish("email.send", {});
        await publisher.publish("email.send", {});

        expect(assertTopology).toHaveBeenCalledTimes(2);
    });

    it.each([
        ["an unknown job type", "email.unknown", {}, undefined],
        ["a payload that is not an object", "email.send", "text", undefined],
        ["an attempt above 3", "email.send", {}, { attempt: 4 }],
        ["an attempt below 1", "email.send", {}, { attempt: 0 }],
        ["a fractional attempt", "email.send", {}, { attempt: 1.5 }],
    ])(
        "refuses %s without touching the broker",
        async (_case, type, payload, options) => {
            const getChannel = vi.fn();
            const { publisher } = buildPublisher({ getChannel });

            await expect(
                publisher.publish(type, payload, options),
            ).rejects.toThrow();
            expect(getChannel).not.toHaveBeenCalled();
        },
    );

    it("propagates a broker that does not confirm the message", async () => {
        const channel = createFakeChannel();
        channel.waitForConfirms.mockRejectedValue(new Error("nack"));
        const { publisher } = buildPublisher({ channel });

        await expect(publisher.publish("email.send", {})).rejects.toThrow(
            "nack",
        );
    });

    it("propagates a broker that cannot be reached", async () => {
        const { publisher } = buildPublisher({
            getChannel: vi.fn(async () => {
                throw new Error("ECONNREFUSED");
            }),
        });

        await expect(publisher.publish("email.send", {})).rejects.toThrow(
            "ECONNREFUSED",
        );
    });
});

describe("jobEnvelopeSchema", () => {
    const validEnvelope = {
        jobId: JOB_ID,
        type: "notifications.dispatch",
        payload: { notificationId: "notification-1" },
        attempt: 3,
        correlationId: REQUEST_ID,
        createdAt: CLOCK_START,
    };

    it("accepts a complete envelope", () => {
        expect(jobEnvelopeSchema.parse(validEnvelope)).toEqual(validEnvelope);
    });

    it.each([
        ["a job id that is not a UUID", { jobId: "job-1" }],
        ["an empty correlation id", { correlationId: "" }],
        [
            "a correlation id over 64 characters",
            { correlationId: "x".repeat(65) },
        ],
        ["a created at that is not ISO", { createdAt: "07/12/2026" }],
        ["an unknown field", { extra: true }],
    ])("refuses %s", (_case, change) => {
        expect(
            jobEnvelopeSchema.safeParse({ ...validEnvelope, ...change })
                .success,
        ).toBe(false);
    });
});

describe("createJobPublisher defaults", () => {
    it("generates a UUID job id and stamps the current time", async () => {
        const channel = createFakeChannel();
        const publisher = createJobPublisher({
            getChannel: vi.fn(async () => channel),
            assertTopology: vi.fn(async () => {}),
            getCorrelationId: () => REQUEST_ID,
        });
        const before = Date.now();

        const envelope = await publisher.publish("email.send", {
            template: "WELCOME",
        });

        expect(envelope.jobId).toMatch(
            /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
        );
        expect(Date.parse(envelope.createdAt)).toBeGreaterThanOrEqual(before);
    });
});
