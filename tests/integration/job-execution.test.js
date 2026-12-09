import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "../../src/lib/prisma.js";
import { jobExecutionRepository } from "../../src/repositories/job-execution-repository.js";
import { resetDatabase } from "./helpers/database.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-09T12:00:00.000Z");

function startJob() {
    return jobExecutionRepository.createProcessing({
        id: JOB_ID,
        type: "email.send",
        attempts: 1,
        payload: { template: "WELCOME" },
        correlationId: "req-integration",
        scheduledAt: NOW,
    });
}

function readJob() {
    return getPrisma().jobExecution.findUnique({ where: { id: JOB_ID } });
}

describe("job execution repository against MySQL", () => {
    beforeEach(async () => {
        await resetDatabase();
    });

    it("records a retry and the completion on the next attempt", async () => {
        await startJob();

        expect(
            await jobExecutionRepository.markRetryScheduled(JOB_ID, 1, {
                lastError: "Error: SMTP down",
                scheduledAt: NOW,
            }),
        ).toBe(true);
        expect(await jobExecutionRepository.findState(JOB_ID)).toEqual({
            id: JOB_ID,
            status: "RETRY_SCHEDULED",
            attempts: 1,
        });
        expect(await jobExecutionRepository.markProcessing(JOB_ID, 2)).toBe(
            true,
        );
        expect(await jobExecutionRepository.markCompleted(JOB_ID, 2, NOW)).toBe(
            true,
        );

        expect(await readJob()).toMatchObject({
            status: "COMPLETED",
            attempts: 2,
            lastError: "Error: SMTP down",
            executedAt: NOW,
        });
    });

    it("restarts an interrupted attempt even when no column changes", async () => {
        await startJob();

        expect(await jobExecutionRepository.markProcessing(JOB_ID, 1)).toBe(
            true,
        );
    });

    it("does not move a finished job nor finish another attempt", async () => {
        await startJob();

        expect(await jobExecutionRepository.markCompleted(JOB_ID, 2, NOW)).toBe(
            false,
        );
        expect(
            await jobExecutionRepository.markDeadLettered(JOB_ID, 1, {
                lastError: "PermanentJobError: Unknown recipient",
            }),
        ).toBe(true);
        expect(await jobExecutionRepository.markProcessing(JOB_ID, 2)).toBe(
            false,
        );

        expect((await readJob()).status).toBe("DEAD_LETTERED");
    });
});
