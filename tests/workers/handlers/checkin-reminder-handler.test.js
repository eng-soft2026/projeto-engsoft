import { describe, expect, it, vi } from "vitest";
import { createCheckInReminderHandler } from "../../../src/workers/handlers/checkin-reminder-handler.js";

function buildHandler() {
    const checkInReminderService = {
        sendDueReminders: vi.fn(async () => ({ sentCount: 1 })),
    };
    return {
        checkInReminderService,
        handler: createCheckInReminderHandler({ checkInReminderService }),
    };
}

describe("createCheckInReminderHandler", () => {
    it("sends the due check-in reminders", async () => {
        const { handler, checkInReminderService } = buildHandler();

        await handler.handle({});

        expect(handler.type).toBe("checkin.reminder");
        expect(checkInReminderService.sendDueReminders).toHaveBeenCalledTimes(
            1,
        );
    });

    it("lets a failure reach the worker so the job is retried", async () => {
        const { handler, checkInReminderService } = buildHandler();
        checkInReminderService.sendDueReminders.mockRejectedValue(
            new Error("MySQL down"),
        );

        await expect(handler.handle({})).rejects.toThrow("MySQL down");
    });

    it("accepts only an empty payload", () => {
        const { handler } = buildHandler();

        expect(handler.payloadSchema.safeParse({}).success).toBe(true);
        expect(handler.payloadSchema.safeParse({ id: "x" }).success).toBe(
            false,
        );
    });
});
