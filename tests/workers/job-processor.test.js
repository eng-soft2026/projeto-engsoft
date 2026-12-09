import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { getCurrentRequestId } from "../../src/lib/request-store.js";
import { PermanentJobError } from "../../src/modules/jobs/permanent-job-error.js";
import { createJobHandlerRegistry } from "../../src/workers/job-handler-registry.js";
import { createJobProcessor } from "../../src/workers/job-processor.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const QUEUE = "email.send";
const JOB_ID = "11111111-1111-4111-8111-111111111111";
const CORRELATION_ID = "req-worker";
const CREATED_AT = "2026-12-09T11:00:00.000Z";
const NOW = "2026-12-09T12:00:00.000Z";
const RETRY_AT = "2026-12-09T12:30:00.000Z";

function createFakeRepository(initialRow = null) {
    const rows = new Map(initialRow ? [[initialRow.id, initialRow]] : []);

    function finish(id, attempt, data) {
        const row = rows.get(id);
        if (row?.status !== "PROCESSING" || row.attempts !== attempt) {
            return false;
        }
        Object.assign(row, data);
        return true;
    }

    return {
        rows,
        findState: vi.fn(async (id) => rows.get(id) ?? null),
        createProcessing: vi.fn(async (data) => {
            rows.set(data.id, { ...data, status: "PROCESSING" });
        }),
        markProcessing: vi.fn(async (id, attempt) => {
            Object.assign(rows.get(id), {
                status: "PROCESSING",
                attempts: attempt,
            });
            return true;
        }),
        markCompleted: vi.fn(async (id, attempt, executedAt) =>
            finish(id, attempt, { status: "COMPLETED", executedAt }),
        ),
        markRetryScheduled: vi.fn(async (id, attempt, data) =>
            finish(id, attempt, { status: "RETRY_SCHEDULED", ...data }),
        ),
        markDeadLettered: vi.fn(async (id, attempt, data) =>
            finish(id, attempt, { status: "DEAD_LETTERED", ...data }),
        ),
    };
}

function createFakeChannel() {
    return {
        publish: vi.fn(() => true),
        waitForConfirms: vi.fn(async () => {}),
        ack: vi.fn(),
    };
}

function buildEnvelope(overrides = {}) {
    return {
        jobId: JOB_ID,
        type: QUEUE,
        payload: { template: "WELCOME" },
        attempt: 1,
        correlationId: CORRELATION_ID,
        createdAt: CREATED_AT,
        ...overrides,
    };
}

function buildMessage(envelope, { redelivered = false } = {}) {
    const content =
        typeof envelope === "string" ? envelope : JSON.stringify(envelope);
    return { content: Buffer.from(content), fields: { redelivered } };
}

function buildContext({ handle = vi.fn(), row, ...handler } = {}) {
    const repository = createFakeRepository(row);
    const channel = createFakeChannel();
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const metrics = { recordJobAttempt: vi.fn() };
    const processor = createJobProcessor({
        registry: createJobHandlerRegistry([
            {
                type: QUEUE,
                payloadSchema: z.object({ template: z.string() }).loose(),
                handle,
                ...handler,
            },
        ]),
        jobExecutionRepository: repository,
        clock: createFakeClock(NOW).now,
        logger,
        metrics,
    });
    return {
        repository,
        channel,
        handle,
        logger,
        metrics,
        process: (message) => processor.process(channel, QUEUE, message),
        readRow: () => repository.rows.get(JOB_ID),
    };
}

function readPublications(channel) {
    return channel.publish.mock.calls.map(([exchange, key, content]) => ({
        exchange,
        key,
        body: JSON.parse(content.toString("utf8")),
    }));
}

function buildRow(overrides) {
    return { id: JOB_ID, status: "PROCESSING", attempts: 1, ...overrides };
}

describe("createJobProcessor", () => {
    it("runs the handler, records COMPLETED and acks", async () => {
        const context = buildContext();
        const message = buildMessage(buildEnvelope());

        await context.process(message);

        expect(context.handle).toHaveBeenCalledWith(
            { template: "WELCOME" },
            { jobId: JOB_ID, attempt: 1, correlationId: CORRELATION_ID },
        );
        expect(context.readRow()).toEqual({
            id: JOB_ID,
            type: QUEUE,
            status: "COMPLETED",
            attempts: 1,
            payload: { template: "WELCOME" },
            correlationId: CORRELATION_ID,
            scheduledAt: new Date(CREATED_AT),
            executedAt: new Date(NOW),
        });
        expect(context.channel.publish).not.toHaveBeenCalled();
        expect(context.channel.ack).toHaveBeenCalledWith(message);
    });

    it("runs the handler with the correlation id of the publisher", async () => {
        let requestId;
        const context = buildContext({
            handle: async () => {
                requestId = getCurrentRequestId();
            },
        });

        await context.process(buildMessage(buildEnvelope()));

        expect(requestId).toBe(CORRELATION_ID);
    });

    it("schedules a retry after a transient failure and completes on the next attempt", async () => {
        const handle = vi.fn().mockRejectedValueOnce(new Error("SMTP down"));
        const context = buildContext({ handle });

        await context.process(buildMessage(buildEnvelope()));

        expect(context.readRow()).toMatchObject({
            status: "RETRY_SCHEDULED",
            attempts: 1,
            lastError: "Error: SMTP down",
            scheduledAt: new Date(RETRY_AT),
        });
        const [retry] = readPublications(context.channel);
        expect(retry).toEqual({
            exchange: "app.events",
            key: "email.send.retry",
            body: buildEnvelope({ attempt: 2 }),
        });
        expect(context.channel.ack).toHaveBeenCalledTimes(1);

        await context.process(buildMessage(retry.body));

        expect(context.readRow()).toMatchObject({
            status: "COMPLETED",
            attempts: 2,
        });
        expect(context.channel.publish).toHaveBeenCalledTimes(1);
    });

    it("dead-letters the job on the third failed attempt (RN104)", async () => {
        const handle = vi.fn().mockRejectedValue(new Error("SMTP down"));
        const context = buildContext({ handle });

        await context.process(buildMessage(buildEnvelope()));
        await context.process(buildMessage(buildEnvelope({ attempt: 2 })));
        await context.process(buildMessage(buildEnvelope({ attempt: 3 })));

        expect(handle).toHaveBeenCalledTimes(3);
        expect(
            readPublications(context.channel).map(({ key, body }) => [
                key,
                body.attempt,
            ]),
        ).toEqual([
            ["email.send.retry", 2],
            ["email.send.retry", 3],
            ["email.send.dlq", 3],
        ]);
        expect(context.readRow()).toMatchObject({
            status: "DEAD_LETTERED",
            attempts: 3,
            lastError: "Error: SMTP down",
        });
        expect(context.channel.ack).toHaveBeenCalledTimes(3);
    });

    it("dead-letters a permanent failure without retrying", async () => {
        const context = buildContext({
            handle: vi
                .fn()
                .mockRejectedValue(new PermanentJobError("Unknown recipient")),
        });

        await context.process(buildMessage(buildEnvelope()));

        expect(context.readRow()).toMatchObject({
            status: "DEAD_LETTERED",
            attempts: 1,
            lastError: "PermanentJobError: Unknown recipient",
        });
        expect(readPublications(context.channel)).toEqual([
            expect.objectContaining({ key: "email.send.dlq" }),
        ]);
    });

    it("never runs the handler with an invalid payload", async () => {
        const context = buildContext();

        await context.process(
            buildMessage(buildEnvelope({ payload: { template: 42 } })),
        );

        expect(context.handle).not.toHaveBeenCalled();
        expect(context.readRow()).toMatchObject({
            status: "DEAD_LETTERED",
            lastError: "PermanentJobError: Invalid payload: template",
        });
        expect(context.channel.ack).toHaveBeenCalledTimes(1);
    });

    it("names the root when the whole payload is refused", async () => {
        const context = buildContext({
            payloadSchema: z.object({}).refine(() => false),
        });

        await context.process(buildMessage(buildEnvelope()));

        expect(context.readRow().lastError).toBe(
            "PermanentJobError: Invalid payload: (root)",
        );
    });

    it.each([
        ["broken JSON", "{not json"],
        ["an incomplete envelope", { jobId: JOB_ID }],
        ["the type of another queue", buildEnvelope({ type: "media.cleanup" })],
        ["more attempts than allowed", buildEnvelope({ attempt: 4 })],
    ])(
        "moves a message with %s to the DLQ untouched",
        async (_label, content) => {
            const context = buildContext();
            const message = buildMessage(content);

            await context.process(message);

            expect(context.channel.publish).toHaveBeenCalledWith(
                "app.events",
                "email.send.dlq",
                message.content,
                { persistent: true },
            );
            expect(context.handle).not.toHaveBeenCalled();
            expect(context.repository.findState).not.toHaveBeenCalled();
            expect(context.channel.ack).toHaveBeenCalledWith(message);
        },
    );

    it.each([
        ["a completed job", { status: "COMPLETED" }, true],
        ["a dead-lettered job", { status: "DEAD_LETTERED" }, false],
        ["an already scheduled retry", { status: "RETRY_SCHEDULED" }, false],
        ["an older attempt", { status: "PROCESSING", attempts: 2 }, true],
    ])("acks %s without running it", async (_label, row, redelivered) => {
        const context = buildContext({ row: buildRow(row) });

        await context.process(buildMessage(buildEnvelope(), { redelivered }));

        expect(context.handle).not.toHaveBeenCalled();
        expect(context.channel.publish).not.toHaveBeenCalled();
        expect(context.channel.ack).toHaveBeenCalledTimes(1);
    });

    it.each([
        ["RETRY_SCHEDULED", "email.send.retry", 2],
        ["DEAD_LETTERED", "email.send.dlq", 1],
    ])(
        "publishes again a redelivered job recorded as %s",
        async (status, key, attempt) => {
            const context = buildContext({ row: buildRow({ status }) });

            await context.process(
                buildMessage(buildEnvelope(), { redelivered: true }),
            );

            expect(context.handle).not.toHaveBeenCalled();
            expect(readPublications(context.channel)).toEqual([
                {
                    exchange: "app.events",
                    key,
                    body: buildEnvelope({ attempt }),
                },
            ]);
            expect(context.channel.ack).toHaveBeenCalledTimes(1);
        },
    );

    it.each([
        ["interrupted", { status: "PROCESSING" }],
        ["registered beforehand", { status: "PENDING", attempts: 0 }],
    ])("runs a job that was %s", async (_label, row) => {
        const context = buildContext({ row: buildRow(row) });

        await context.process(
            buildMessage(buildEnvelope(), { redelivered: true }),
        );

        expect(context.handle).toHaveBeenCalledTimes(1);
        expect(context.readRow().status).toBe("COMPLETED");
    });

    it("does not run nor ack when the job changed state before starting", async () => {
        const context = buildContext({ row: buildRow() });
        context.repository.markProcessing.mockResolvedValue(false);

        await expect(
            context.process(buildMessage(buildEnvelope())),
        ).rejects.toThrow("changed state");

        expect(context.handle).not.toHaveBeenCalled();
        expect(context.channel.ack).not.toHaveBeenCalled();
    });

    it.each([
        ["markRetryScheduled", new Error("SMTP down")],
        ["markDeadLettered", new PermanentJobError("Unknown recipient")],
    ])(
        "publishes nothing when %s finds another state",
        async (method, error) => {
            const context = buildContext({
                handle: vi.fn().mockRejectedValue(error),
            });
            context.repository[method].mockResolvedValue(false);

            await context.process(buildMessage(buildEnvelope()));

            expect(context.channel.publish).not.toHaveBeenCalled();
            expect(context.channel.ack).toHaveBeenCalledTimes(1);
        },
    );

    it("does not ack when the broker refuses the retry", async () => {
        const context = buildContext({
            handle: vi.fn().mockRejectedValue(new Error("SMTP down")),
        });
        context.channel.waitForConfirms.mockRejectedValue(new Error("nack"));

        await expect(
            context.process(buildMessage(buildEnvelope())),
        ).rejects.toThrow("nack");

        expect(context.readRow().status).toBe("RETRY_SCHEDULED");
        expect(context.channel.ack).not.toHaveBeenCalled();
    });

    it("masks the sensitive fields in the record but not for the handler", async () => {
        const context = buildContext({ sensitiveFields: ["link"] });
        const payload = { template: "RESET", link: "endereco-de-teste" };

        await context.process(buildMessage(buildEnvelope({ payload })));

        expect(context.handle).toHaveBeenCalledWith(
            payload,
            expect.any(Object),
        );
        expect(context.readRow().payload).toEqual({
            template: "RESET",
            link: "[REDACTED]",
        });
    });

    it("limits the recorded error to the column size", async () => {
        const context = buildContext({
            handle: vi.fn().mockRejectedValue("x".repeat(2000)),
        });

        await context.process(buildMessage(buildEnvelope()));

        expect(context.readRow().lastError).toBe("x".repeat(1000));
    });

    it("runs a job requeued by an administrator as a new attempt 1", async () => {
        const context = buildContext({
            row: buildRow({
                status: "PENDING",
                attempts: 0,
                lastError: "Error: SMTP down",
            }),
        });
        const message = buildMessage(buildEnvelope());

        await context.process(message);

        expect(context.handle).toHaveBeenCalledOnce();
        expect(context.repository.markProcessing).toHaveBeenCalledWith(
            JOB_ID,
            1,
        );
        expect(context.readRow()).toMatchObject({
            status: "COMPLETED",
            attempts: 1,
        });
        expect(context.channel.ack).toHaveBeenCalledWith(message);
    });

    describe("observability", () => {
        const LOG_CONTEXT = {
            jobId: JOB_ID,
            type: QUEUE,
            attempt: 1,
            correlationId: CORRELATION_ID,
        };

        it("logs and counts a completed attempt", async () => {
            const context = buildContext();

            await context.process(buildMessage(buildEnvelope()));

            expect(context.logger.info).toHaveBeenCalledWith(
                "Job completed",
                LOG_CONTEXT,
            );
            expect(
                context.metrics.recordJobAttempt,
            ).toHaveBeenCalledExactlyOnceWith(QUEUE, "completed");
        });

        it("logs a warning and counts a scheduled retry", async () => {
            const context = buildContext({
                handle: vi.fn().mockRejectedValue(new Error("SMTP down")),
            });

            await context.process(buildMessage(buildEnvelope()));

            expect(context.logger.warn).toHaveBeenCalledWith(
                "Job retry scheduled",
                { ...LOG_CONTEXT, error: expect.any(Object) },
            );
            expect(
                context.metrics.recordJobAttempt,
            ).toHaveBeenCalledExactlyOnceWith(QUEUE, "retry_scheduled");
            expect(context.logger.error).not.toHaveBeenCalled();
        });

        it("alerts with an error log and counts a dead-lettered job", async () => {
            const context = buildContext({
                handle: vi
                    .fn()
                    .mockRejectedValue(
                        new PermanentJobError("Unknown recipient"),
                    ),
            });

            await context.process(buildMessage(buildEnvelope()));

            expect(context.logger.error).toHaveBeenCalledWith(
                "Job dead-lettered",
                {
                    ...LOG_CONTEXT,
                    error: expect.any(Object),
                    deadLetterQueue: "email.send.dlq",
                },
            );
            expect(
                context.metrics.recordJobAttempt,
            ).toHaveBeenCalledExactlyOnceWith(QUEUE, "dead_lettered");
        });

        it("alerts and counts an invalid envelope sent to the dead-letter queue", async () => {
            const context = buildContext();

            await context.process(buildMessage("{not json"));

            expect(context.logger.error).toHaveBeenCalledWith(
                "Invalid job envelope dead-lettered",
                { queue: QUEUE, deadLetterQueue: "email.send.dlq" },
            );
            expect(
                context.metrics.recordJobAttempt,
            ).toHaveBeenCalledExactlyOnceWith(QUEUE, "dead_lettered");
        });

        it("counts nothing when the attempt is not executed", async () => {
            const context = buildContext({
                row: buildRow({ status: "COMPLETED" }),
            });

            await context.process(buildMessage(buildEnvelope()));

            expect(context.metrics.recordJobAttempt).not.toHaveBeenCalled();
            expect(context.logger.info).toHaveBeenCalledWith(
                "Job delivery not executed",
                { ...LOG_CONTEXT, action: "SKIP" },
            );
        });

        it("counts nothing when another worker already recorded the failure", async () => {
            const context = buildContext({
                handle: vi.fn().mockRejectedValue(new Error("SMTP down")),
            });
            context.repository.markRetryScheduled.mockResolvedValue(false);

            await context.process(buildMessage(buildEnvelope()));

            expect(context.metrics.recordJobAttempt).not.toHaveBeenCalled();
            expect(context.logger.warn).not.toHaveBeenCalled();
        });
    });
});
