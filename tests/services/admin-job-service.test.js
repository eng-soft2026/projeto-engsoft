import { describe, expect, it, vi } from "vitest";
import {
    ConflictError,
    ForbiddenError,
    NotFoundError,
    ServiceUnavailableError,
} from "../../src/lib/errors.js";
import { createAdminJobService } from "../../src/services/admin-job-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const NOW = "2026-12-09T15:00:00.000Z";
const TRANSACTION_CLIENT = Object.freeze({ id: "transaction-client" });
const ADMIN = Object.freeze({ id: "admin-1", role: "ADMIN" });
const MANAGER = Object.freeze({ id: "manager-1", role: "MANAGER" });
const CONTEXT = Object.freeze({
    requestId: "req-1",
    ipAddress: "203.0.113.7",
    userAgent: "Mozilla/5.0",
});

function buildJob(overrides = {}) {
    return {
        id: JOB_ID,
        type: "notifications.dispatch",
        referenceType: null,
        referenceId: null,
        status: "DEAD_LETTERED",
        attempts: 3,
        payload: { event: "HOTEL_APPROVED", hotelId: "hotel-1" },
        lastError: "Error: SMTP down",
        correlationId: "req-origin",
        scheduledAt: new Date("2026-12-09T13:00:00Z"),
        executedAt: null,
        createdAt: new Date("2026-12-09T12:00:00Z"),
        ...overrides,
    };
}

function createWorld({
    storedJob = buildJob(),
    wasMarked = true,
    publishError = null,
} = {}) {
    const jobExecutionRepository = {
        listForAdmin: vi.fn().mockResolvedValue([buildJob()]),
        countForAdmin: vi.fn().mockResolvedValue(21),
        findForAdmin: vi
            .fn()
            .mockResolvedValueOnce(storedJob)
            .mockResolvedValue(buildJob({ status: "PENDING", attempts: 0 })),
        requeueIfDeadLettered: vi.fn().mockResolvedValue(wasMarked),
        restoreDeadLettered: vi.fn().mockResolvedValue(true),
    };
    const jobPublisher = {
        publish: publishError
            ? vi.fn().mockRejectedValue(publishError)
            : vi.fn().mockResolvedValue({ jobId: JOB_ID, attempt: 1 }),
    };
    const auditLogger = { recordAdminAction: vi.fn().mockResolvedValue({}) };
    const transactionRunner = {
        run: vi.fn((work) => work(TRANSACTION_CLIENT)),
    };
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const service = createAdminJobService({
        jobExecutionRepository,
        jobPublisher,
        auditLogger,
        transactionRunner,
        clock: createFakeClock(NOW).now,
        logger,
    });
    return {
        service,
        jobExecutionRepository,
        jobPublisher,
        auditLogger,
        logger,
    };
}

describe("adminJobService.listJobs", () => {
    it("lists dead-lettered jobs by default with page metadata", async () => {
        const world = createWorld();

        const result = await world.service.listJobs(ADMIN, {
            page: 2,
            pageSize: 10,
        });

        expect(world.jobExecutionRepository.listForAdmin).toHaveBeenCalledWith({
            status: "DEAD_LETTERED",
            type: undefined,
            skip: 10,
            take: 10,
        });
        expect(world.jobExecutionRepository.countForAdmin).toHaveBeenCalledWith(
            { status: "DEAD_LETTERED", type: undefined },
        );
        expect(result).toEqual({
            items: [buildJob()],
            page: 2,
            pageSize: 10,
            total: 21,
        });
    });

    it("filters jobs waiting for a retry by type", async () => {
        const world = createWorld();

        await world.service.listJobs(ADMIN, {
            status: "retrying",
            type: "email.send",
        });

        expect(world.jobExecutionRepository.listForAdmin).toHaveBeenCalledWith({
            status: "RETRY_SCHEDULED",
            type: "email.send",
            skip: 0,
            take: 20,
        });
    });

    it("refuses a user that is not an administrator", async () => {
        const world = createWorld();

        await expect(world.service.listJobs(MANAGER)).rejects.toBeInstanceOf(
            ForbiddenError,
        );
        expect(
            world.jobExecutionRepository.listForAdmin,
        ).not.toHaveBeenCalled();
    });
});

describe("adminJobService.requeueJob", () => {
    it("resets the job, audits the action and publishes a new attempt 1", async () => {
        const world = createWorld();

        const result = await world.service.requeueJob(
            ADMIN,
            JOB_ID,
            { reason: "SMTP voltou." },
            CONTEXT,
        );

        expect(
            world.jobExecutionRepository.requeueIfDeadLettered,
        ).toHaveBeenCalledWith(JOB_ID, new Date(NOW), TRANSACTION_CLIENT);
        expect(world.auditLogger.recordAdminAction).toHaveBeenCalledWith(
            {
                admin: ADMIN,
                action: "REQUEUE",
                entityType: "JOB_EXECUTION",
                entityId: JOB_ID,
                beforeData: {
                    type: "notifications.dispatch",
                    status: "DEAD_LETTERED",
                    attempts: 3,
                    lastError: "Error: SMTP down",
                },
                afterData: {
                    type: "notifications.dispatch",
                    status: "PENDING",
                    attempts: 0,
                },
                reason: "SMTP voltou.",
                context: CONTEXT,
            },
            TRANSACTION_CLIENT,
        );
        expect(world.jobPublisher.publish).toHaveBeenCalledWith(
            "notifications.dispatch",
            { event: "HOTEL_APPROVED", hotelId: "hotel-1" },
            { jobId: JOB_ID },
        );
        expect(result).toEqual({
            job: buildJob({ status: "PENDING", attempts: 0 }),
        });
    });

    it("publishes only after the transaction is committed", async () => {
        const world = createWorld();
        world.auditLogger.recordAdminAction.mockImplementation(async () => {
            expect(world.jobPublisher.publish).not.toHaveBeenCalled();
        });

        await world.service.requeueJob(
            ADMIN,
            JOB_ID,
            { reason: "Motivo." },
            CONTEXT,
        );

        expect(world.jobPublisher.publish).toHaveBeenCalledOnce();
    });

    it("returns 404 for an unknown job", async () => {
        const world = createWorld({ storedJob: null });

        const error = await world.service
            .requeueJob(ADMIN, JOB_ID, { reason: "Motivo." }, CONTEXT)
            .catch((caught) => caught);

        expect(error).toBeInstanceOf(NotFoundError);
        expect(error.code).toBe("JOB_NOT_FOUND");
        expect(world.jobPublisher.publish).not.toHaveBeenCalled();
    });

    it.each(["PENDING", "PROCESSING", "RETRY_SCHEDULED", "COMPLETED"])(
        "refuses a %s job",
        async (status) => {
            const world = createWorld({ storedJob: buildJob({ status }) });

            await expect(
                world.service.requeueJob(
                    ADMIN,
                    JOB_ID,
                    { reason: "Motivo." },
                    CONTEXT,
                ),
            ).rejects.toMatchObject({ code: "JOB_NOT_DEAD_LETTERED" });
            expect(
                world.jobExecutionRepository.requeueIfDeadLettered,
            ).not.toHaveBeenCalled();
            expect(world.auditLogger.recordAdminAction).not.toHaveBeenCalled();
            expect(world.jobPublisher.publish).not.toHaveBeenCalled();
        },
    );

    it("refuses when another request requeued the job first", async () => {
        const world = createWorld({ wasMarked: false });

        await expect(
            world.service.requeueJob(
                ADMIN,
                JOB_ID,
                { reason: "Motivo." },
                CONTEXT,
            ),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(world.auditLogger.recordAdminAction).not.toHaveBeenCalled();
        expect(world.jobPublisher.publish).not.toHaveBeenCalled();
    });

    it("refuses a job whose recorded payload has masked fields", async () => {
        const world = createWorld({
            storedJob: buildJob({
                type: "email.send",
                payload: {
                    userId: "user-1",
                    template: "PASSWORD_RESET",
                    data: { token: "[REDACTED]" },
                },
            }),
        });

        await expect(
            world.service.requeueJob(
                ADMIN,
                JOB_ID,
                { reason: "Motivo." },
                CONTEXT,
            ),
        ).rejects.toMatchObject({ code: "JOB_NOT_REQUEUEABLE" });
        expect(
            world.jobExecutionRepository.requeueIfDeadLettered,
        ).not.toHaveBeenCalled();
        expect(world.jobPublisher.publish).not.toHaveBeenCalled();
    });

    it("restores the dead-lettered state when the broker refuses the job", async () => {
        const world = createWorld({ publishError: new Error("broker down") });

        await expect(
            world.service.requeueJob(
                ADMIN,
                JOB_ID,
                { reason: "Motivo." },
                CONTEXT,
            ),
        ).rejects.toBeInstanceOf(ServiceUnavailableError);
        expect(
            world.jobExecutionRepository.restoreDeadLettered,
        ).toHaveBeenCalledWith(JOB_ID, 3);
        expect(world.logger.error).toHaveBeenCalledWith(
            "Job requeue publish failed",
            expect.objectContaining({ jobId: JOB_ID }),
        );
    });

    it("refuses a user that is not an administrator", async () => {
        const world = createWorld();

        await expect(
            world.service.requeueJob(
                MANAGER,
                JOB_ID,
                { reason: "Motivo." },
                CONTEXT,
            ),
        ).rejects.toBeInstanceOf(ForbiddenError);
        expect(
            world.jobExecutionRepository.findForAdmin,
        ).not.toHaveBeenCalled();
    });
});
