import { describe, expect, it } from "vitest";
import {
    ADMIN_JOBS_PATH,
    buildAdminJobsHref,
    readAdminJobsQuery,
} from "../../../src/modules/jobs/admin-job-filters.js";
import { JOB_TYPES } from "../../../src/modules/jobs/job-queues.js";

const DEFAULT_PAGE_SIZE = 20;

describe("readAdminJobsQuery", () => {
    it("returns no filters and the first page by default", () => {
        expect(readAdminJobsQuery()).toEqual({
            filters: {},
            page: 1,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("maps the valid filters and the page", () => {
        expect(
            readAdminJobsQuery({
                status: " retrying ",
                type: JOB_TYPES.REFUND_PROCESS,
                page: "3",
            }),
        ).toEqual({
            filters: { status: "retrying", type: JOB_TYPES.REFUND_PROCESS },
            page: 3,
            pageSize: DEFAULT_PAGE_SIZE,
        });
    });

    it("ignores empty, invalid and unknown filters and an invalid page", () => {
        expect(
            readAdminJobsQuery({
                status: "lost",
                type: "",
                other: "x",
                page: "zero",
            }),
        ).toEqual({ filters: {}, page: 1, pageSize: DEFAULT_PAGE_SIZE });
    });
});

describe("buildAdminJobsHref", () => {
    it("returns the bare path without filters on the first page", () => {
        expect(buildAdminJobsHref()).toBe(ADMIN_JOBS_PATH);
    });

    it("keeps the filters and the page", () => {
        expect(
            buildAdminJobsHref(
                { status: "failed", type: JOB_TYPES.EMAIL_SEND },
                2,
            ),
        ).toBe("/admin/jobs?status=failed&type=email.send&page=2");
    });
});
