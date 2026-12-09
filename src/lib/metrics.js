import { Counter, Gauge, Histogram, Registry } from "prom-client";

const METRIC_PREFIX = "hotel_booking_";
const HTTP_DURATION_BUCKETS = [0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

export const HOLD_METRIC_EVENTS = Object.freeze({
    CREATED: "created",
    EXPIRED: "expired",
});

export const RESERVATION_METRIC_EVENTS = Object.freeze({
    CREATED: "created",
    CONFIRMED: "confirmed",
    CANCELLED: "cancelled",
});

export const JOB_METRIC_OUTCOMES = Object.freeze({
    COMPLETED: "completed",
    RETRY_SCHEDULED: "retry_scheduled",
    DEAD_LETTERED: "dead_lettered",
});

export function createAppMetrics({ registry = new Registry() } = {}) {
    function define(Type, name, help, labelNames, options = {}) {
        return new Type({
            name: `${METRIC_PREFIX}${name}`,
            help,
            labelNames,
            registers: [registry],
            ...options,
        });
    }

    const httpRequests = define(
        Counter,
        "http_requests_total",
        "HTTP requests by normalized route, method and status.",
        ["route", "method", "status"],
    );
    const httpRequestDuration = define(
        Histogram,
        "http_request_duration_seconds",
        "HTTP request latency by normalized route and method.",
        ["route", "method"],
        { buckets: HTTP_DURATION_BUCKETS },
    );
    const holds = define(
        Counter,
        "reservation_holds_total",
        "Reservation holds by event (created, expired).",
        ["event"],
    );
    const reservations = define(
        Counter,
        "reservations_total",
        "Reservations by event (created, confirmed, cancelled).",
        ["event"],
    );
    const availabilityConflicts = define(
        Counter,
        "availability_conflicts_total",
        "Requests refused by an availability conflict, by error code.",
        ["code"],
    );
    const jobExecutions = define(
        Gauge,
        "job_executions",
        "Stored job executions by job type and status.",
        ["type", "status"],
    );
    const jobAttempts = define(
        Counter,
        "job_attempts_total",
        "Job attempts finished by the worker, by job type and outcome (completed, retry_scheduled, dead_lettered).",
        ["type", "outcome"],
    );
    const deadLetterMessages = define(
        Gauge,
        "job_dead_letter_messages",
        "Messages waiting in the dead-letter queue of each job type.",
        ["type"],
    );
    const payments = define(Gauge, "payments", "Stored payments by status.", [
        "status",
    ]);

    function replaceGauge(gauge, rows) {
        gauge.reset();
        for (const { labels, count } of rows) {
            gauge.set(labels, count);
        }
    }

    function increment(counter, labels, count) {
        if (count > 0) {
            counter.inc(labels, count);
        }
    }

    return Object.freeze({
        contentType: registry.contentType,

        recordHttpRequest({ route, method, status, durationSeconds }) {
            httpRequests.inc({ route, method, status: String(status) });
            httpRequestDuration.observe({ route, method }, durationSeconds);
        },

        recordHolds(event, count = 1) {
            increment(holds, { event }, count);
        },

        recordReservations(event, count = 1) {
            increment(reservations, { event }, count);
        },

        recordAvailabilityConflict(code) {
            availabilityConflicts.inc({ code });
        },

        recordJobAttempt(type, outcome) {
            jobAttempts.inc({ type, outcome });
        },

        setDeadLetterQueueDepths(depths) {
            replaceGauge(
                deadLetterMessages,
                depths.map(({ type, count }) => ({
                    labels: { type },
                    count,
                })),
            );
        },

        setJobExecutionCounts(groups) {
            replaceGauge(
                jobExecutions,
                groups.map(({ type, status, count }) => ({
                    labels: { type, status },
                    count,
                })),
            );
        },

        setPaymentCounts(groups) {
            replaceGauge(
                payments,
                groups.map(({ status, count }) => ({
                    labels: { status },
                    count,
                })),
            );
        },

        render() {
            return registry.metrics();
        },
    });
}

const globalForMetrics = globalThis;

function resolveAppMetrics() {
    if (!globalForMetrics.appMetrics) {
        globalForMetrics.appMetrics = createAppMetrics();
    }
    return globalForMetrics.appMetrics;
}

export const appMetrics = resolveAppMetrics();
