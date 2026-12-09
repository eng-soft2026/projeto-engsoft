import { describe, expect, it, vi } from "vitest";
import { createMetricsService } from "../../src/services/metrics-service.js";

function createMetrics() {
    return {
        contentType: "text/plain; version=0.0.4; charset=utf-8",
        setJobExecutionCounts: vi.fn(),
        setPaymentCounts: vi.fn(),
        setDeadLetterQueueDepths: vi.fn(),
        render: vi.fn().mockResolvedValue("hotel_booking_payments 1"),
    };
}

function createService(overrides = {}) {
    const metrics = createMetrics();
    const jobExecutionRepository = {
        groupByTypeAndStatus: vi.fn().mockResolvedValue([
            {
                type: "email.send",
                status: "DEAD_LETTERED",
                _count: { _all: 2 },
            },
        ]),
    };
    const paymentRepository = {
        groupByStatus: vi
            .fn()
            .mockResolvedValue([{ status: "PAID", _count: { _all: 4 } }]),
    };
    const deadLetterQueueStats = {
        readDepths: vi
            .fn()
            .mockResolvedValue([{ type: "email.send", count: 3 }]),
    };
    const logger = { warn: vi.fn() };
    const service = createMetricsService({
        metrics,
        jobExecutionRepository,
        paymentRepository,
        deadLetterQueueStats,
        logger,
        ...overrides,
    });
    return { service, metrics, jobExecutionRepository, logger };
}

describe("MetricsService.renderMetrics", () => {
    it("refreshes the stored job and payment counts before rendering", async () => {
        const { service, metrics } = createService();

        const result = await service.renderMetrics();

        expect(metrics.setJobExecutionCounts).toHaveBeenCalledWith([
            { type: "email.send", status: "DEAD_LETTERED", count: 2 },
        ]);
        expect(metrics.setPaymentCounts).toHaveBeenCalledWith([
            { status: "PAID", count: 4 },
        ]);
        expect(result).toEqual({
            contentType: "text/plain; version=0.0.4; charset=utf-8",
            body: "hotel_booking_payments 1",
        });
    });

    it("drops the stored counts and still renders when the database fails", async () => {
        const { service, metrics, logger } = createService({
            jobExecutionRepository: {
                groupByTypeAndStatus: vi
                    .fn()
                    .mockRejectedValue(new Error("database down")),
            },
        });

        const result = await service.renderMetrics();

        expect(metrics.setJobExecutionCounts).toHaveBeenCalledWith([]);
        expect(metrics.setPaymentCounts).toHaveBeenCalledWith([]);
        expect(logger.warn).toHaveBeenCalledOnce();
        expect(result.body).toBe("hotel_booking_payments 1");
    });

    it("reads the dead-letter queue depths from the broker", async () => {
        const { service, metrics } = createService();

        await service.renderMetrics();

        expect(metrics.setDeadLetterQueueDepths).toHaveBeenCalledWith([
            { type: "email.send", count: 3 },
        ]);
    });

    it("drops the dead-letter queue depths and keeps the stored counts when the broker fails", async () => {
        const { service, metrics, logger } = createService({
            deadLetterQueueStats: {
                readDepths: vi.fn().mockRejectedValue(new Error("broker down")),
            },
        });

        const result = await service.renderMetrics();

        expect(metrics.setDeadLetterQueueDepths).toHaveBeenCalledWith([]);
        expect(metrics.setJobExecutionCounts).toHaveBeenCalledWith([
            { type: "email.send", status: "DEAD_LETTERED", count: 2 },
        ]);
        expect(logger.warn).toHaveBeenCalledWith(
            "Dead-letter queue metrics not refreshed",
            expect.objectContaining({ error: expect.any(Object) }),
        );
        expect(result.body).toBe("hotel_booking_payments 1");
    });
});
