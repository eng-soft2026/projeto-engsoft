import { describe, expect, it } from "vitest";
import { ApiError } from "../../../src/lib/api-client.js";
import { ERROR_CODES } from "../../../src/lib/errors.js";
import {
    ADMIN_JOB_REASON_MAX_LENGTH,
    buildAdminJobRequeueRequest,
    isForbiddenError,
    validateAdminJobReason,
} from "../../../src/modules/jobs/admin-job-actions.js";

describe("validateAdminJobReason", () => {
    it("requires a non-blank reason", () => {
        expect(validateAdminJobReason()).toBe(
            "Informe o motivo do reenfileiramento.",
        );
        expect(validateAdminJobReason("   ")).toBe(
            "Informe o motivo do reenfileiramento.",
        );
    });

    it("limits the reason length", () => {
        expect(
            validateAdminJobReason("a".repeat(ADMIN_JOB_REASON_MAX_LENGTH + 1)),
        ).toBe(
            `O motivo deve ter no máximo ${ADMIN_JOB_REASON_MAX_LENGTH} caracteres.`,
        );
        expect(validateAdminJobReason("SMTP restabelecido")).toBeNull();
    });
});

describe("buildAdminJobRequeueRequest", () => {
    it("posts the trimmed reason to the requeue route", () => {
        expect(buildAdminJobRequeueRequest("job-1", "  motivo  ")).toEqual({
            path: "/api/admin/jobs/job-1/requeue",
            options: { method: "POST", body: { reason: "motivo" } },
        });
    });
});

describe("isForbiddenError", () => {
    it("detects only a 403 response", () => {
        expect(
            isForbiddenError(
                new ApiError({ status: 403, code: ERROR_CODES.FORBIDDEN }),
            ),
        ).toBe(true);
        expect(
            isForbiddenError(
                new ApiError({ status: 409, code: ERROR_CODES.JOB_NOT_FOUND }),
            ),
        ).toBe(false);
        expect(isForbiddenError(new Error("falha"))).toBe(false);
    });
});
