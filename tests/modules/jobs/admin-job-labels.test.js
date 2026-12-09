import { describe, expect, it } from "vitest";
import { JOB_EXECUTION_STATUSES } from "../../../src/constants/job-execution.js";
import {
    ADMIN_JOB_STATUS_OPTIONS,
    ADMIN_JOB_TYPE_OPTIONS,
    formatJobDateTime,
    getJobStatusLabel,
    getJobStatusTone,
    isJobRequeueable,
} from "../../../src/modules/jobs/admin-job-labels.js";
import { JOB_QUEUE_NAMES } from "../../../src/modules/jobs/job-queues.js";

describe("admin job labels", () => {
    it("offers the list status filters and every queue", () => {
        expect(ADMIN_JOB_STATUS_OPTIONS.map(({ value }) => value)).toEqual([
            "failed",
            "retrying",
        ]);
        expect(ADMIN_JOB_TYPE_OPTIONS.map(({ value }) => value)).toEqual(
            JOB_QUEUE_NAMES,
        );
    });

    it("labels every status and falls back to the raw value", () => {
        for (const status of Object.values(JOB_EXECUTION_STATUSES)) {
            expect(getJobStatusLabel(status)).not.toBe(status);
        }
        expect(getJobStatusLabel("OTHER")).toBe("OTHER");
        expect(getJobStatusTone(JOB_EXECUTION_STATUSES.DEAD_LETTERED)).toBe(
            "danger",
        );
        expect(getJobStatusTone(JOB_EXECUTION_STATUSES.PENDING)).toBe(
            "neutral",
        );
    });

    it("allows the requeue only for a dead-lettered job", () => {
        expect(
            isJobRequeueable({ status: JOB_EXECUTION_STATUSES.DEAD_LETTERED }),
        ).toBe(true);
        expect(
            isJobRequeueable({
                status: JOB_EXECUTION_STATUSES.RETRY_SCHEDULED,
            }),
        ).toBe(false);
    });

    it("formats dates in the business time zone", () => {
        expect(formatJobDateTime(null)).toBeNull();
        const formatted = formatJobDateTime("2026-11-20T15:00:00.000Z");
        expect(formatted).toContain("20/11/2026");
        expect(formatted).toContain("12:00:00");
    });
});
