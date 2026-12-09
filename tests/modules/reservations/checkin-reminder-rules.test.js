import { describe, expect, it } from "vitest";
import {
    buildCheckInReminderIds,
    isCheckInReminderDue,
    resolveCheckInInstant,
    resolveReminderCheckInRange,
} from "../../../src/modules/reservations/checkin-reminder-rules.js";

const TIME_ZONE = "America/Sao_Paulo";
const NOW = new Date("2026-12-09T12:00:00.000Z");

describe("checkin-reminder-rules", () => {
    it("resolves the check-in instant in the business time zone", () => {
        expect(
            resolveCheckInInstant(
                new Date("2026-12-11T00:00:00.000Z"),
                new Date("1970-01-01T14:00:00.000Z"),
                TIME_ZONE,
            ),
        ).toEqual(new Date("2026-12-11T17:00:00.000Z"));
    });

    it.each([
        ["exactly 48 h ahead", "2026-12-11T12:00:00.000Z", true],
        ["inside the window", "2026-12-10T09:00:00.000Z", true],
        ["one minute after the window", "2026-12-11T12:01:00.000Z", false],
        ["already started", "2026-12-09T12:00:00.000Z", false],
        ["in the past", "2026-12-08T17:00:00.000Z", false],
    ])("is due when the check-in is %s: %s", (_label, instant, expected) => {
        expect(isCheckInReminderDue(new Date(instant), NOW)).toBe(expected);
    });

    it("covers the civil dates from today to 48 h ahead", () => {
        expect(resolveReminderCheckInRange(NOW, TIME_ZONE)).toEqual({
            from: new Date("2026-12-09T00:00:00.000Z"),
            to: new Date("2026-12-11T00:00:00.000Z"),
        });
    });

    it("uses the civil date of Sao Paulo near midnight", () => {
        expect(
            resolveReminderCheckInRange(
                new Date("2026-12-10T02:00:00.000Z"),
                TIME_ZONE,
            ),
        ).toEqual({
            from: new Date("2026-12-09T00:00:00.000Z"),
            to: new Date("2026-12-11T00:00:00.000Z"),
        });
    });

    it("derives stable and distinct ids per reservation", () => {
        const first = buildCheckInReminderIds("reservation-a");

        expect(buildCheckInReminderIds("reservation-a")).toEqual(first);
        expect(first.notificationId).not.toBe(first.emailJobId);
        expect(
            buildCheckInReminderIds("reservation-b").notificationId,
        ).not.toBe(first.notificationId);
    });
});
