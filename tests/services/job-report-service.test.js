import { describe, expect, it, vi } from "vitest";
import {
    createJobReportService,
    formatJobReport,
} from "../../src/services/job-report-service.js";
import { createFakeClock } from "../helpers/factories/fake-clock.js";

const NOW = "2026-12-09T12:00:00.000Z";
const JOB_ID = "11111111-1111-4111-8111-111111111111";

const DEAD_LETTERED_JOB = {
    id: JOB_ID,
    type: "email.send",
    referenceType: null,
    referenceId: null,
    status: "DEAD_LETTERED",
    attempts: 3,
    payload: { template: "WELCOME" },
    lastError: "Error: SMTP down",
    correlationId: "req-worker",
    scheduledAt: new Date("2026-12-09T10:00:00.000Z"),
    executedAt: null,
    createdAt: new Date("2026-12-09T09:00:00.000Z"),
};

function createService() {
    const jobExecutionRepository = {
        groupByTypeAndStatus: vi.fn().mockResolvedValue([
            {
                type: "refund.process",
                status: "COMPLETED",
                _count: { _all: 4 },
            },
            { type: "email.send", status: "COMPLETED", _count: { _all: 7 } },
            {
                type: "email.send",
                status: "DEAD_LETTERED",
                _count: { _all: 2 },
            },
            {
                type: "email.send",
                status: "RETRY_SCHEDULED",
                _count: { _all: 1 },
            },
        ]),
        listForAdmin: vi.fn().mockResolvedValue([DEAD_LETTERED_JOB]),
    };
    const service = createJobReportService({
        jobExecutionRepository,
        clock: createFakeClock(NOW).now,
    });
    return { service, jobExecutionRepository };
}

describe("JobReportService.buildReport", () => {
    it("counts JOB_EXECUTION rows by type and status with totals", async () => {
        const { service } = createService();

        const report = await service.buildReport();

        expect(report.generatedAt).toEqual(new Date(NOW));
        expect(report.types).toEqual([
            {
                type: "email.send",
                counts: {
                    PENDING: 0,
                    PROCESSING: 0,
                    COMPLETED: 7,
                    RETRY_SCHEDULED: 1,
                    DEAD_LETTERED: 2,
                },
                total: 10,
            },
            {
                type: "refund.process",
                counts: {
                    PENDING: 0,
                    PROCESSING: 0,
                    COMPLETED: 4,
                    RETRY_SCHEDULED: 0,
                    DEAD_LETTERED: 0,
                },
                total: 4,
            },
        ]);
        expect(report.totals).toEqual({
            counts: {
                PENDING: 0,
                PROCESSING: 0,
                COMPLETED: 11,
                RETRY_SCHEDULED: 1,
                DEAD_LETTERED: 2,
            },
            total: 14,
        });
    });

    it("lists the latest dead-lettered jobs without the payload", async () => {
        const { service, jobExecutionRepository } = createService();

        const report = await service.buildReport({ recentLimit: 5 });

        expect(jobExecutionRepository.listForAdmin).toHaveBeenCalledWith({
            status: "DEAD_LETTERED",
            skip: 0,
            take: 5,
        });
        expect(report.recentDeadLettered).toEqual([
            {
                id: JOB_ID,
                type: "email.send",
                attempts: 3,
                lastError: "Error: SMTP down",
                correlationId: "req-worker",
                createdAt: DEAD_LETTERED_JOB.createdAt,
            },
        ]);
    });
});

describe("formatJobReport", () => {
    it("renders the table and the dead-lettered jobs as plain text", async () => {
        const { service } = createService();

        const text = formatJobReport(await service.buildReport());

        expect(text).toContain(
            "Job report from JOB_EXECUTION at 2026-12-09T12:00:00.000Z",
        );
        expect(text).toMatch(
            /^TYPE\s+PENDING\s+PROCESSING\s+COMPLETED\s+RETRY_SCHEDULED\s+DEAD_LETTERED\s+TOTAL$/m,
        );
        expect(text).toMatch(/^email\.send\s+0\s+0\s+7\s+1\s+2\s+10$/m);
        expect(text).toMatch(/^ALL\s+0\s+0\s+11\s+1\s+2\s+14$/m);
        expect(text).toContain("Dead-lettered jobs: 2");
        expect(text).toContain(
            `- ${JOB_ID} email.send attempts=3 correlationId=req-worker createdAt=2026-12-09T09:00:00.000Z: Error: SMTP down`,
        );
        expect(text).not.toContain("WELCOME");
    });

    it("renders an empty report", () => {
        const text = formatJobReport({
            generatedAt: new Date(NOW),
            types: [],
            totals: {
                counts: {
                    PENDING: 0,
                    PROCESSING: 0,
                    COMPLETED: 0,
                    RETRY_SCHEDULED: 0,
                    DEAD_LETTERED: 0,
                },
                total: 0,
            },
            recentDeadLettered: [],
        });

        expect(text).toMatch(/^ALL\s+0\s+0\s+0\s+0\s+0\s+0$/m);
        expect(text).toContain("Dead-lettered jobs: 0");
    });
});
