import { describe, expect, it } from "vitest";
import {
    buildConfirmationHref,
    CANCELLED_DESCRIPTION,
    CONFIRMATION_STATES,
    DECLINED_PAYMENT_DESCRIPTION,
    describeDeclinedReservation,
    EXPIRED_DESCRIPTION,
    parseRedirectStatus,
    resolveConfirmationState,
} from "../../../src/modules/payments/payment-confirmation.js";

const NOW = new Date("2026-12-09T12:00:00.000Z");
const ACTIVE_HOLD = "2026-12-09T12:10:00.000Z";
const EXPIRED_HOLD = "2026-12-09T11:50:00.000Z";

function buildReservation(status, holdExpiresAt = ACTIVE_HOLD) {
    return { id: "reservation-1", status, holdExpiresAt };
}

describe("resolveConfirmationState", () => {
    it.each(["CONFIRMED", "PARTIALLY_CANCELLED", "COMPLETED", "NO_SHOW"])(
        "treats %s as confirmed by the server",
        (status) => {
            expect(
                resolveConfirmationState(buildReservation(status), {
                    now: NOW,
                    redirectStatus: "failed",
                }),
            ).toBe(CONFIRMATION_STATES.CONFIRMED);
        },
    );

    it("keeps waiting while the payment is pending and the hold is active", () => {
        expect(
            resolveConfirmationState(buildReservation("PENDING_PAYMENT"), {
                now: NOW,
                redirectStatus: "succeeded",
            }),
        ).toBe(CONFIRMATION_STATES.PENDING);
    });

    it("never reports confirmed only from the Stripe redirect", () => {
        expect(
            resolveConfirmationState(buildReservation("PENDING_PAYMENT"), {
                now: NOW,
                redirectStatus: "succeeded",
            }),
        ).not.toBe(CONFIRMATION_STATES.CONFIRMED);
    });

    it("reports declined when Stripe reports a failed payment", () => {
        expect(
            resolveConfirmationState(buildReservation("PENDING_PAYMENT"), {
                now: NOW,
                redirectStatus: "failed",
            }),
        ).toBe(CONFIRMATION_STATES.DECLINED);
    });

    it("reports declined when the hold expired", () => {
        expect(
            resolveConfirmationState(
                buildReservation("PENDING_PAYMENT", EXPIRED_HOLD),
                { now: NOW, redirectStatus: null },
            ),
        ).toBe(CONFIRMATION_STATES.DECLINED);
    });

    it("reports declined for a cancelled reservation", () => {
        expect(
            resolveConfirmationState(buildReservation("CANCELLED"), {
                now: NOW,
                redirectStatus: null,
            }),
        ).toBe(CONFIRMATION_STATES.DECLINED);
    });
});

describe("describeDeclinedReservation", () => {
    it("explains each reason", () => {
        expect(
            describeDeclinedReservation(buildReservation("CANCELLED"), NOW),
        ).toBe(CANCELLED_DESCRIPTION);
        expect(
            describeDeclinedReservation(
                buildReservation("PENDING_PAYMENT", EXPIRED_HOLD),
                NOW,
            ),
        ).toBe(EXPIRED_DESCRIPTION);
        expect(
            describeDeclinedReservation(
                buildReservation("PENDING_PAYMENT"),
                NOW,
            ),
        ).toBe(DECLINED_PAYMENT_DESCRIPTION);
    });
});

describe("parseRedirectStatus", () => {
    it("accepts only the Stripe redirect statuses", () => {
        expect(parseRedirectStatus("succeeded")).toBe("succeeded");
        expect(parseRedirectStatus("processing")).toBe("processing");
        expect(parseRedirectStatus("failed")).toBe("failed");
        expect(parseRedirectStatus("other")).toBeNull();
        expect(parseRedirectStatus(["failed"])).toBeNull();
        expect(parseRedirectStatus(undefined)).toBeNull();
    });
});

describe("buildConfirmationHref", () => {
    it("points to the confirmation screen of the reservation", () => {
        expect(buildConfirmationHref("reservation-1")).toBe(
            "/reservations/reservation-1/confirmation",
        );
    });
});
