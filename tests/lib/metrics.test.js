import { describe, expect, it } from "vitest";
import {
    createAppMetrics,
    HOLD_METRIC_EVENTS,
    JOB_METRIC_OUTCOMES,
    RESERVATION_METRIC_EVENTS,
} from "../../src/lib/metrics.js";

const UUID_PATTERN =
    /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function readSample(text, name, labels) {
    const line = text
        .split("\n")
        .find((entry) => entry.startsWith(`${name}{${labels}}`));
    return line ? Number(line.split(" ").pop()) : undefined;
}

describe("createAppMetrics", () => {
    it("counts HTTP requests by normalized route, method and status", async () => {
        const metrics = createAppMetrics();

        metrics.recordHttpRequest({
            route: "/api/hotels/[id]",
            method: "GET",
            status: 200,
            durationSeconds: 0.04,
        });
        metrics.recordHttpRequest({
            route: "/api/hotels/[id]",
            method: "GET",
            status: 200,
            durationSeconds: 0.3,
        });
        const text = await metrics.render();

        expect(
            readSample(
                text,
                "hotel_booking_http_requests_total",
                'route="/api/hotels/[id]",method="GET",status="200"',
            ),
        ).toBe(2);
        expect(
            readSample(
                text,
                "hotel_booking_http_request_duration_seconds_count",
                'route="/api/hotels/[id]",method="GET"',
            ),
        ).toBe(2);
    });

    it("counts hold, reservation and availability conflict events", async () => {
        const metrics = createAppMetrics();

        metrics.recordHolds(HOLD_METRIC_EVENTS.CREATED);
        metrics.recordHolds(HOLD_METRIC_EVENTS.EXPIRED, 3);
        metrics.recordHolds(HOLD_METRIC_EVENTS.EXPIRED, 0);
        metrics.recordReservations(RESERVATION_METRIC_EVENTS.CREATED);
        metrics.recordReservations(RESERVATION_METRIC_EVENTS.CONFIRMED);
        metrics.recordReservations(RESERVATION_METRIC_EVENTS.CANCELLED);
        metrics.recordAvailabilityConflict("ROOM_NOT_AVAILABLE");
        const text = await metrics.render();

        expect(
            readSample(
                text,
                "hotel_booking_reservation_holds_total",
                'event="created"',
            ),
        ).toBe(1);
        expect(
            readSample(
                text,
                "hotel_booking_reservation_holds_total",
                'event="expired"',
            ),
        ).toBe(3);
        for (const event of ["created", "confirmed", "cancelled"]) {
            expect(
                readSample(
                    text,
                    "hotel_booking_reservations_total",
                    `event="${event}"`,
                ),
            ).toBe(1);
        }
        expect(
            readSample(
                text,
                "hotel_booking_availability_conflicts_total",
                'code="ROOM_NOT_AVAILABLE"',
            ),
        ).toBe(1);
    });

    it("replaces the stored job and payment counts on every refresh", async () => {
        const metrics = createAppMetrics();

        metrics.setJobExecutionCounts([
            { type: "email.send", status: "DEAD_LETTERED", count: 2 },
        ]);
        metrics.setPaymentCounts([{ status: "PAID", count: 5 }]);
        metrics.setJobExecutionCounts([
            { type: "email.send", status: "COMPLETED", count: 7 },
        ]);
        const text = await metrics.render();

        expect(
            readSample(
                text,
                "hotel_booking_job_executions",
                'type="email.send",status="COMPLETED"',
            ),
        ).toBe(7);
        expect(
            readSample(
                text,
                "hotel_booking_job_executions",
                'type="email.send",status="DEAD_LETTERED"',
            ),
        ).toBeUndefined();
        expect(
            readSample(text, "hotel_booking_payments", 'status="PAID"'),
        ).toBe(5);
    });

    it("never carries ids in the labels", async () => {
        const metrics = createAppMetrics();

        metrics.recordHttpRequest({
            route: "/api/reservations/[id]",
            method: "PATCH",
            status: 409,
            durationSeconds: 0.1,
        });
        metrics.recordReservations(RESERVATION_METRIC_EVENTS.CREATED);
        const text = await metrics.render();

        expect(text).not.toMatch(UUID_PATTERN);
        expect(text).not.toContain("@");
    });

    it("keeps separate registries per instance", async () => {
        const first = createAppMetrics();
        const second = createAppMetrics();

        first.recordReservations(RESERVATION_METRIC_EVENTS.CREATED);

        expect(
            readSample(
                await second.render(),
                "hotel_booking_reservations_total",
                'event="created"',
            ),
        ).toBeUndefined();
        expect(first.contentType).toContain("text/plain");
    });

    it("counts job attempts by type and outcome", async () => {
        const metrics = createAppMetrics();

        metrics.recordJobAttempt("email.send", JOB_METRIC_OUTCOMES.COMPLETED);
        metrics.recordJobAttempt("email.send", JOB_METRIC_OUTCOMES.COMPLETED);
        metrics.recordJobAttempt(
            "email.send",
            JOB_METRIC_OUTCOMES.RETRY_SCHEDULED,
        );
        metrics.recordJobAttempt(
            "refund.process",
            JOB_METRIC_OUTCOMES.DEAD_LETTERED,
        );
        const text = await metrics.render();

        expect(
            readSample(
                text,
                "hotel_booking_job_attempts_total",
                'type="email.send",outcome="completed"',
            ),
        ).toBe(2);
        expect(
            readSample(
                text,
                "hotel_booking_job_attempts_total",
                'type="email.send",outcome="retry_scheduled"',
            ),
        ).toBe(1);
        expect(
            readSample(
                text,
                "hotel_booking_job_attempts_total",
                'type="refund.process",outcome="dead_lettered"',
            ),
        ).toBe(1);
    });

    it("replaces the dead-letter queue depths at each refresh", async () => {
        const metrics = createAppMetrics();

        metrics.setDeadLetterQueueDepths([
            { type: "email.send", count: 2 },
            { type: "refund.process", count: 1 },
        ]);
        metrics.setDeadLetterQueueDepths([{ type: "email.send", count: 5 }]);
        const text = await metrics.render();

        expect(
            readSample(
                text,
                "hotel_booking_job_dead_letter_messages",
                'type="email.send"',
            ),
        ).toBe(5);
        expect(
            readSample(
                text,
                "hotel_booking_job_dead_letter_messages",
                'type="refund.process"',
            ),
        ).toBeUndefined();
    });
});
