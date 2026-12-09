import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPrisma } from "../../src/lib/prisma.js";
import { createEmailService } from "../../src/services/email-service.js";
import { resetDatabase } from "./helpers/database.js";
import { createUser } from "./helpers/fixtures.js";

const JOB_ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-09T12:00:00.000Z");

function buildService(send) {
    return createEmailService({
        transport: { send },
        renderTemplate: () => ({
            subject: "Assunto",
            html: "<p>Olá</p>",
            text: "Olá",
        }),
        clock: () => NOW,
    });
}

function readDeliveries() {
    return getPrisma().emailDelivery.findMany();
}

describe("e-mail delivery against MySQL", () => {
    let email;

    beforeEach(async () => {
        await resetDatabase();
        const user = await createUser();
        email = { userId: user.id, template: "WELCOME", data: {} };
    });

    it("keeps one row from the failed attempt to the sent e-mail", async () => {
        const send = vi
            .fn()
            .mockRejectedValueOnce(new Error("SMTP down"))
            .mockResolvedValue();
        const service = buildService(send);

        await expect(
            service.deliver(email, { jobId: JOB_ID, attempt: 1 }),
        ).rejects.toThrow("SMTP down");
        expect(await readDeliveries()).toMatchObject([
            {
                id: JOB_ID,
                status: "PENDING",
                attemptCount: 1,
                lastError: "Error: SMTP down",
                sentAt: null,
            },
        ]);

        await service.deliver(email, { jobId: JOB_ID, attempt: 2 });
        await service.deliver(email, { jobId: JOB_ID, attempt: 2 });

        expect(send).toHaveBeenCalledTimes(2);
        expect(await readDeliveries()).toMatchObject([
            {
                id: JOB_ID,
                userId: email.userId,
                status: "SENT",
                attemptCount: 2,
                lastError: null,
                sentAt: NOW,
            },
        ]);
    });

    it("stores the last attempt as FAILED", async () => {
        const service = buildService(
            vi.fn().mockRejectedValue(new Error("SMTP down")),
        );

        await expect(
            service.deliver(email, { jobId: JOB_ID, attempt: 3 }),
        ).rejects.toThrow("SMTP down");

        expect(await readDeliveries()).toMatchObject([
            { id: JOB_ID, status: "FAILED", attemptCount: 3, sentAt: null },
        ]);
    });
});
