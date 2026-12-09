import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMAIL_LAST_ERROR_MAX_LENGTH } from "../../src/constants/email.js";
import { PermanentJobError } from "../../src/modules/jobs/permanent-job-error.js";
import { createEmailService } from "../../src/services/email-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";

const USER = Object.freeze({
    id: "user-1",
    name: "Ana Souza",
    email: "ana@example.com",
});

const WELCOME = Object.freeze({
    userId: USER.id,
    template: "WELCOME",
    data: {},
});

const MESSAGE = Object.freeze({
    subject: "Assunto",
    html: "<p>Olá</p>",
    text: "Olá",
});

describe("emailService.deliver", () => {
    let clock;
    let emailDeliveryRepository;
    let userRepository;
    let transport;
    let renderTemplate;
    let service;

    beforeEach(() => {
        clock = createFakeClock();
        emailDeliveryRepository = {
            findState: vi.fn(async () => null),
            startAttempt: vi.fn(async () => {}),
            markSent: vi.fn(async () => {}),
            recordFailure: vi.fn(async () => {}),
        };
        userRepository = { findById: vi.fn(async () => USER) };
        transport = { send: vi.fn(async () => {}) };
        renderTemplate = vi.fn(() => MESSAGE);
        service = createEmailService({
            emailDeliveryRepository,
            userRepository,
            transport,
            renderTemplate,
            clock: clock.now,
        });
    });

    it("sends to the address stored for the user and records the delivery", async () => {
        await service.deliver(
            { ...WELCOME, notificationId: "notification-1" },
            { jobId: JOB_ID, attempt: 1 },
        );

        expect(renderTemplate).toHaveBeenCalledWith(
            "WELCOME",
            {},
            { recipientName: "Ana Souza" },
        );
        expect(emailDeliveryRepository.startAttempt).toHaveBeenCalledWith({
            id: JOB_ID,
            userId: USER.id,
            notificationId: "notification-1",
            recipient: USER.email,
            subject: "Assunto",
            attemptCount: 1,
        });
        expect(transport.send).toHaveBeenCalledWith({
            recipientName: "Ana Souza",
            recipient: USER.email,
            ...MESSAGE,
        });
        expect(emailDeliveryRepository.markSent).toHaveBeenCalledWith(
            JOB_ID,
            clock.now(),
        );
        expect(emailDeliveryRepository.recordFailure).not.toHaveBeenCalled();
    });

    it("does not send again an e-mail already sent", async () => {
        emailDeliveryRepository.findState.mockResolvedValueOnce({
            id: JOB_ID,
            status: "SENT",
            attemptCount: 1,
        });

        await service.deliver(WELCOME, { jobId: JOB_ID, attempt: 1 });

        expect(transport.send).not.toHaveBeenCalled();
        expect(emailDeliveryRepository.startAttempt).not.toHaveBeenCalled();
    });

    it("sends on the retry of a pending delivery", async () => {
        emailDeliveryRepository.findState.mockResolvedValueOnce({
            id: JOB_ID,
            status: "PENDING",
            attemptCount: 1,
        });

        await service.deliver(WELCOME, { jobId: JOB_ID, attempt: 2 });

        expect(emailDeliveryRepository.startAttempt).toHaveBeenCalledWith(
            expect.objectContaining({ id: JOB_ID, attemptCount: 2 }),
        );
        expect(transport.send).toHaveBeenCalledTimes(1);
    });

    it.each([
        [1, new Error("SMTP down"), "PENDING"],
        [2, new Error("SMTP down"), "PENDING"],
        [3, new Error("SMTP down"), "FAILED"],
        [1, new PermanentJobError("Recipient rejected"), "FAILED"],
    ])(
        "records the failure of attempt %i (%s) as %s and rethrows it",
        async (attempt, error, status) => {
            transport.send.mockRejectedValueOnce(error);

            await expect(
                service.deliver(WELCOME, { jobId: JOB_ID, attempt }),
            ).rejects.toBe(error);

            expect(emailDeliveryRepository.recordFailure).toHaveBeenCalledWith(
                JOB_ID,
                { status, lastError: `${error.name}: ${error.message}` },
            );
            expect(emailDeliveryRepository.markSent).not.toHaveBeenCalled();
        },
    );

    it("cuts the stored error to the column size", async () => {
        transport.send.mockRejectedValueOnce(new Error("x".repeat(2000)));

        await expect(
            service.deliver(WELCOME, { jobId: JOB_ID, attempt: 1 }),
        ).rejects.toThrow();

        const [, { lastError }] =
            emailDeliveryRepository.recordFailure.mock.calls[0];
        expect(lastError).toHaveLength(EMAIL_LAST_ERROR_MAX_LENGTH);
    });

    it("never sends a password reset link that already expired", async () => {
        const email = {
            userId: USER.id,
            template: "PASSWORD_RESET",
            data: {
                token: "token-de-recuperacao",
                expiresAt: clock.now().toISOString(),
            },
        };

        await expect(
            service.deliver(email, { jobId: JOB_ID, attempt: 2 }),
        ).rejects.toBeInstanceOf(PermanentJobError);

        expect(transport.send).not.toHaveBeenCalled();
        expect(emailDeliveryRepository.recordFailure).toHaveBeenCalledWith(
            JOB_ID,
            expect.objectContaining({ status: "FAILED" }),
        );
    });

    it("sends a password reset link that is still valid", async () => {
        const email = {
            userId: USER.id,
            template: "PASSWORD_RESET",
            data: {
                token: "token-de-recuperacao",
                expiresAt: new Date(clock.now().getTime() + 1).toISOString(),
            },
        };

        await service.deliver(email, { jobId: JOB_ID, attempt: 2 });

        expect(transport.send).toHaveBeenCalledTimes(1);
    });

    it("fails for good when the user does not exist", async () => {
        userRepository.findById.mockResolvedValueOnce(null);

        await expect(
            service.deliver(WELCOME, { jobId: JOB_ID, attempt: 1 }),
        ).rejects.toBeInstanceOf(PermanentJobError);
        expect(emailDeliveryRepository.startAttempt).not.toHaveBeenCalled();
    });
});
