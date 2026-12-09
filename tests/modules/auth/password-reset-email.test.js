import { describe, expect, it, vi } from "vitest";
import { createPasswordResetEmailPublisher } from "../../../src/modules/auth/password-reset-email.js";
import { buildPasswordResetRequestedEvent } from "../../../src/modules/auth/password-reset-events.js";

describe("createPasswordResetEmailPublisher", () => {
    it("queues the password reset e-mail with the token and its deadline", async () => {
        const emailQueue = { enqueue: vi.fn(async () => {}) };
        const publisher = createPasswordResetEmailPublisher({ emailQueue });

        await publisher.publish(
            buildPasswordResetRequestedEvent({
                userId: "user-1",
                email: "ana@example.com",
                name: "Ana Souza",
                token: "token-de-recuperacao",
                expiresAt: new Date("2026-12-09T17:15:00.000Z"),
                occurredAt: new Date("2026-12-09T16:15:00.000Z"),
            }),
        );

        expect(emailQueue.enqueue).toHaveBeenCalledWith({
            userId: "user-1",
            template: "PASSWORD_RESET",
            data: {
                token: "token-de-recuperacao",
                expiresAt: "2026-12-09T17:15:00.000Z",
            },
        });
    });
});
