import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    SEARCH_METRICS_RATE_LIMITED_MESSAGE,
    UNKNOWN_IP_ADDRESS,
    createSearchMetricsService,
} from "../../src/services/search-metrics-service.js";

const UNIT_A = "a1c2e3f4-1111-4aaa-8bbb-000000000001";
const UNIT_B = "a1c2e3f4-1111-4aaa-8bbb-000000000002";
const SEARCH_ID = "a1c2e3f4-2222-4aaa-8bbb-000000000003";
const CUSTOMER = Object.freeze({ id: "customer-1", role: "CUSTOMER" });
const IP_ADDRESS = "203.0.113.7";

function createRateLimiter({ isLimited = false } = {}) {
    return {
        check: vi.fn().mockResolvedValue({
            isLimited,
            retryAfterSeconds: isLimited ? 45 : 0,
        }),
        recordFailure: vi.fn().mockResolvedValue(undefined),
    };
}

function createRepository() {
    return {
        findPublicUnitIds: vi.fn(async (ids) => ids),
        findSearchOwnerId: vi.fn().mockResolvedValue(CUSTOMER.id),
        createImpressions: vi.fn(async (rows) => rows.length),
        createClick: vi.fn().mockResolvedValue({ id: "click-1" }),
    };
}

describe("createSearchMetricsService", () => {
    let repository;
    let impressionRateLimiter;
    let clickRateLimiter;

    function createService() {
        return createSearchMetricsService({
            searchMetricsRepository: repository,
            impressionRateLimiter,
            clickRateLimiter,
        });
    }

    beforeEach(() => {
        repository = createRepository();
        impressionRateLimiter = createRateLimiter();
        clickRateLimiter = createRateLimiter();
    });

    describe("recordImpressions", () => {
        it("records one anonymous impression per public unit", async () => {
            const result = await createService().recordImpressions(
                { unitIds: [UNIT_A, UNIT_B] },
                { ipAddress: IP_ADDRESS },
            );

            expect(result).toEqual({ recorded: 2 });
            expect(repository.createImpressions).toHaveBeenCalledWith([
                { unitId: UNIT_A, userId: null, searchId: null },
                { unitId: UNIT_B, userId: null, searchId: null },
            ]);
            expect(impressionRateLimiter.check).toHaveBeenCalledWith(
                IP_ADDRESS,
            );
            expect(impressionRateLimiter.recordFailure).toHaveBeenCalledWith(
                IP_ADDRESS,
            );
            expect(repository.findSearchOwnerId).not.toHaveBeenCalled();
        });

        it("skips units that are not public", async () => {
            repository.findPublicUnitIds.mockResolvedValue([UNIT_B]);

            const result = await createService().recordImpressions({
                unitIds: [UNIT_A, UNIT_B],
            });

            expect(result).toEqual({ recorded: 1 });
            expect(repository.createImpressions).toHaveBeenCalledWith([
                { unitId: UNIT_B, userId: null, searchId: null },
            ]);
        });

        it("writes nothing when no unit is public", async () => {
            repository.findPublicUnitIds.mockResolvedValue([]);

            const result = await createService().recordImpressions({
                unitIds: [UNIT_A],
            });

            expect(result).toEqual({ recorded: 0 });
            expect(repository.createImpressions).not.toHaveBeenCalled();
        });

        it("links the user and a search the user owns", async () => {
            await createService().recordImpressions(
                { unitIds: [UNIT_A], searchId: SEARCH_ID },
                { user: CUSTOMER },
            );

            expect(repository.findSearchOwnerId).toHaveBeenCalledWith(
                SEARCH_ID,
            );
            expect(repository.createImpressions).toHaveBeenCalledWith([
                { unitId: UNIT_A, userId: CUSTOMER.id, searchId: SEARCH_ID },
            ]);
        });

        it("drops a search that belongs to another user", async () => {
            repository.findSearchOwnerId.mockResolvedValue("someone-else");

            await createService().recordImpressions(
                { unitIds: [UNIT_A], searchId: SEARCH_ID },
                { user: CUSTOMER },
            );

            expect(repository.createImpressions).toHaveBeenCalledWith([
                { unitId: UNIT_A, userId: CUSTOMER.id, searchId: null },
            ]);
        });

        it("drops the search of an anonymous visitor", async () => {
            await createService().recordImpressions({
                unitIds: [UNIT_A],
                searchId: SEARCH_ID,
            });

            expect(repository.findSearchOwnerId).not.toHaveBeenCalled();
            expect(repository.createImpressions).toHaveBeenCalledWith([
                { unitId: UNIT_A, userId: null, searchId: null },
            ]);
        });

        it("rejects with 429 data when the IP is rate limited", async () => {
            impressionRateLimiter = createRateLimiter({ isLimited: true });

            await expect(
                createService().recordImpressions(
                    { unitIds: [UNIT_A] },
                    { ipAddress: IP_ADDRESS },
                ),
            ).rejects.toMatchObject({
                code: "RATE_LIMITED",
                message: SEARCH_METRICS_RATE_LIMITED_MESSAGE,
                retryAfterSeconds: 45,
            });
            expect(impressionRateLimiter.recordFailure).not.toHaveBeenCalled();
            expect(repository.createImpressions).not.toHaveBeenCalled();
        });

        it("rate limits requests without an IP under a shared key", async () => {
            await createService().recordImpressions({ unitIds: [UNIT_A] });

            expect(impressionRateLimiter.check).toHaveBeenCalledWith(
                UNKNOWN_IP_ADDRESS,
            );
        });
    });

    describe("recordClick", () => {
        it("records a click on a public unit", async () => {
            const result = await createService().recordClick(
                { unitId: UNIT_A, searchId: SEARCH_ID },
                { user: CUSTOMER, ipAddress: IP_ADDRESS },
            );

            expect(result).toEqual({ recorded: 1 });
            expect(repository.createClick).toHaveBeenCalledWith({
                unitId: UNIT_A,
                userId: CUSTOMER.id,
                searchId: SEARCH_ID,
            });
            expect(clickRateLimiter.check).toHaveBeenCalledWith(IP_ADDRESS);
            expect(impressionRateLimiter.check).not.toHaveBeenCalled();
        });

        it("answers 404 for a unit that is not public", async () => {
            repository.findPublicUnitIds.mockResolvedValue([]);

            await expect(
                createService().recordClick({ unitId: UNIT_A }),
            ).rejects.toMatchObject({ code: "UNIT_NOT_FOUND" });
            expect(repository.createClick).not.toHaveBeenCalled();
        });

        it("rejects when the IP is rate limited", async () => {
            clickRateLimiter = createRateLimiter({ isLimited: true });

            await expect(
                createService().recordClick({ unitId: UNIT_A }),
            ).rejects.toMatchObject({ code: "RATE_LIMITED" });
            expect(repository.findPublicUnitIds).not.toHaveBeenCalled();
        });
    });
});
