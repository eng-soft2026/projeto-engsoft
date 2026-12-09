import { describe, expect, it, vi } from "vitest";
import { createEmailQueue } from "../../../src/modules/notifications/email-queue.js";

const USER_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";

function buildContext() {
    const jobPublisher = { publish: vi.fn(async () => {}) };
    return { jobPublisher, emailQueue: createEmailQueue({ jobPublisher }) };
}

describe("createEmailQueue", () => {
    it("publishes an email.send job", async () => {
        const { jobPublisher, emailQueue } = buildContext();
        const email = {
            userId: USER_ID,
            template: "HOTEL_APPROVED",
            data: { hotelId: USER_ID, hotelName: "Hotel Mar" },
            notificationId: USER_ID,
        };

        await emailQueue.enqueue(email);

        expect(jobPublisher.publish).toHaveBeenCalledWith("email.send", email, {
            jobId: undefined,
        });
    });

    it("publishes with the given job id", async () => {
        const { jobPublisher, emailQueue } = buildContext();

        await emailQueue.enqueue(
            { userId: USER_ID, template: "WELCOME", data: {} },
            { jobId: USER_ID },
        );

        expect(jobPublisher.publish).toHaveBeenCalledWith(
            "email.send",
            { userId: USER_ID, template: "WELCOME", data: {} },
            { jobId: USER_ID },
        );
    });

    it.each([
        ["an unknown template", { template: "UNKNOWN" }],
        ["data of another template", { data: { hotelName: "Hotel Mar" } }],
        ["an invalid user", { userId: "user-1" }],
        ["an extra field", { recipient: "outra@example.com" }],
    ])("refuses %s before publishing", async (_, change) => {
        const { jobPublisher, emailQueue } = buildContext();

        await expect(
            emailQueue.enqueue({
                userId: USER_ID,
                template: "WELCOME",
                data: {},
                ...change,
            }),
        ).rejects.toThrow();
        expect(jobPublisher.publish).not.toHaveBeenCalled();
    });

    it("lets a broker failure reach the caller", async () => {
        const { jobPublisher, emailQueue } = buildContext();
        jobPublisher.publish.mockRejectedValueOnce(new Error("broker down"));

        await expect(
            emailQueue.enqueue({
                userId: USER_ID,
                template: "WELCOME",
                data: {},
            }),
        ).rejects.toThrow("broker down");
    });
});
