import { describe, expect, it, vi } from "vitest";
import { createEmailHandler } from "../../../src/workers/handlers/email-handler.js";
import {
    createJobHandlerRegistry,
    maskSensitiveFields,
} from "../../../src/workers/job-handler-registry.js";

const USER_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const JOB_ID = "11111111-1111-4111-8111-111111111111";

const PASSWORD_RESET = Object.freeze({
    userId: USER_ID,
    template: "PASSWORD_RESET",
    data: {
        token: "token-de-recuperacao",
        expiresAt: "2026-12-09T17:15:00.000Z",
    },
});

function buildHandler() {
    const emailService = { deliver: vi.fn(async () => {}) };
    return { emailService, handler: createEmailHandler({ emailService }) };
}

describe("createEmailHandler", () => {
    it("is a valid handler of the email.send queue", () => {
        const { handler } = buildHandler();

        expect(createJobHandlerRegistry([handler]).types).toEqual([
            "email.send",
        ]);
    });

    it("delivers the e-mail with the job id and the attempt", async () => {
        const { handler, emailService } = buildHandler();

        await handler.handle(PASSWORD_RESET, {
            jobId: JOB_ID,
            attempt: 2,
            correlationId: "req-1",
        });

        expect(emailService.deliver).toHaveBeenCalledWith(PASSWORD_RESET, {
            jobId: JOB_ID,
            attempt: 2,
        });
    });

    it("lets a failure reach the worker so the job is retried", async () => {
        const { handler, emailService } = buildHandler();
        emailService.deliver.mockRejectedValueOnce(new Error("SMTP down"));

        await expect(
            handler.handle(PASSWORD_RESET, { jobId: JOB_ID, attempt: 1 }),
        ).rejects.toThrow("SMTP down");
    });

    it("masks the password reset token in JOB_EXECUTION", () => {
        const { handler } = buildHandler();

        const masked = maskSensitiveFields(
            PASSWORD_RESET,
            handler.sensitiveFields,
        );

        expect(JSON.stringify(masked)).not.toContain("token-de-recuperacao");
        expect(masked.data.expiresAt).toBe(PASSWORD_RESET.data.expiresAt);
    });

    it("validates the payload of each template", () => {
        const { handler } = buildHandler();

        expect(handler.payloadSchema.safeParse(PASSWORD_RESET).success).toBe(
            true,
        );
        expect(
            handler.payloadSchema.safeParse({ ...PASSWORD_RESET, data: {} })
                .success,
        ).toBe(false);
    });
});
