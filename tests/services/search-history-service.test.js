import { describe, expect, it, vi } from "vitest";
import { MAX_RECENT_SEARCHES } from "../../src/constants/search.js";
import {
    buildSearchDestination,
    createSearchHistoryService,
    selectSearchesToDiscard,
} from "../../src/services/search-history-service.js";
import { calendarDateToDate } from "../../src/utils/calendar-date.js";

const USER = Object.freeze({ id: "user-1" });

const QUERY = Object.freeze({
    q: undefined,
    city: "Gramado",
    state: "RS",
    neighborhood: undefined,
    checkIn: "2027-03-10",
    checkOut: "2027-03-12",
    adults: 2,
    children: 1,
    rooms: 1,
});

const FILTERS = Object.freeze({
    q: null,
    city: "Gramado",
    state: "RS",
    neighborhood: null,
    adults: 2,
    children: 1,
    rooms: 1,
    minPrice: null,
    maxPrice: null,
    minRating: null,
    amenityIds: null,
    accessible: null,
    acceptsPets: null,
    bedTypes: null,
    minArea: null,
    maxArea: null,
    lat: null,
    lng: null,
    radiusKm: null,
});

function buildStoredSearch(id, overrides = {}) {
    return {
        id,
        destination: "Santos, SP",
        checkIn: calendarDateToDate("2027-01-10"),
        checkOut: calendarDateToDate("2027-01-12"),
        guests: 2,
        filters: { ...FILTERS, city: "Santos", state: "SP", children: 0 },
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        ...overrides,
    };
}

function createFakeLogger() {
    return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function createService(existing = []) {
    const client = { name: "transaction-client" };
    const searchHistoryRepository = {
        findByUser: vi.fn().mockResolvedValue(existing),
        create: vi.fn().mockResolvedValue({ id: "search-new" }),
        detachMetrics: vi.fn().mockResolvedValue(undefined),
        deleteMany: vi.fn().mockResolvedValue(0),
    };
    const transactionRunner = { run: vi.fn((work) => work(client)) };
    const logger = createFakeLogger();
    const service = createSearchHistoryService({
        searchHistoryRepository,
        transactionRunner,
        logger,
    });
    return {
        service,
        searchHistoryRepository,
        transactionRunner,
        client,
        logger,
    };
}

describe("buildSearchDestination", () => {
    it("joins the filled location fields", () => {
        expect(
            buildSearchDestination({
                q: "Serra",
                neighborhood: "Centro",
                city: "Gramado",
                state: "RS",
            }),
        ).toBe("Serra, Centro, Gramado, RS");
        expect(buildSearchDestination({})).toBe("");
    });

    it("truncates to the column length", () => {
        const long = "a".repeat(150);

        expect(buildSearchDestination({ q: long, city: long })).toHaveLength(
            200,
        );
    });
});

describe("selectSearchesToDiscard", () => {
    const entry = {
        destination: "Gramado, RS",
        checkIn: "2027-03-10",
        checkOut: "2027-03-12",
        guests: 3,
        filters: FILTERS,
    };

    it("discards a previous identical search", () => {
        const duplicate = buildStoredSearch("old", {
            destination: "Gramado, RS",
            checkIn: calendarDateToDate("2027-03-10"),
            checkOut: calendarDateToDate("2027-03-12"),
            guests: 3,
            filters: { rooms: 1, ...FILTERS },
        });

        expect(
            selectSearchesToDiscard(
                [buildStoredSearch("other"), duplicate],
                entry,
            ),
        ).toEqual(["old"]);
    });

    it("keeps room for the new search within the limit", () => {
        const existing = Array.from(
            { length: MAX_RECENT_SEARCHES },
            (_, index) =>
                buildStoredSearch(`search-${index}`, { guests: index + 1 }),
        );

        expect(selectSearchesToDiscard(existing, entry)).toEqual([
            `search-${MAX_RECENT_SEARCHES - 1}`,
        ]);
    });
});

describe("createSearchHistoryService", () => {
    describe("recordSearch", () => {
        it("skips anonymous users", async () => {
            const { service, transactionRunner } = createService();

            expect(await service.recordSearch(null, QUERY)).toBeNull();
            expect(transactionRunner.run).not.toHaveBeenCalled();
        });

        it("skips searches without dates", async () => {
            const { service, transactionRunner } = createService();

            const searchId = await service.recordSearch(USER, {
                ...QUERY,
                checkIn: undefined,
                checkOut: undefined,
            });

            expect(searchId).toBeNull();
            expect(transactionRunner.run).not.toHaveBeenCalled();
        });

        it("stores the search of a signed-in user", async () => {
            const { service, searchHistoryRepository, client } =
                createService();

            const searchId = await service.recordSearch(USER, QUERY);

            expect(searchId).toBe("search-new");
            expect(searchHistoryRepository.create).toHaveBeenCalledWith(
                {
                    userId: USER.id,
                    destination: "Gramado, RS",
                    checkIn: calendarDateToDate("2027-03-10"),
                    checkOut: calendarDateToDate("2027-03-12"),
                    guests: 3,
                    filters: FILTERS,
                },
                client,
            );
            expect(searchHistoryRepository.deleteMany).not.toHaveBeenCalled();
        });

        it("detaches metrics before pruning past the limit", async () => {
            const existing = Array.from(
                { length: MAX_RECENT_SEARCHES + 1 },
                (_, index) =>
                    buildStoredSearch(`search-${index}`, { guests: index + 1 }),
            );
            const { service, searchHistoryRepository, client } =
                createService(existing);

            await service.recordSearch(USER, QUERY);

            const pruned = [
                `search-${MAX_RECENT_SEARCHES - 1}`,
                `search-${MAX_RECENT_SEARCHES}`,
            ];
            expect(searchHistoryRepository.detachMetrics).toHaveBeenCalledWith(
                pruned,
                client,
            );
            expect(searchHistoryRepository.deleteMany).toHaveBeenCalledWith(
                pruned,
                client,
            );
            expect(
                searchHistoryRepository.detachMetrics.mock
                    .invocationCallOrder[0],
            ).toBeLessThan(
                searchHistoryRepository.deleteMany.mock.invocationCallOrder[0],
            );
        });

        it("does not fail the search when the write fails", async () => {
            const { service, searchHistoryRepository, logger } =
                createService();
            searchHistoryRepository.create.mockRejectedValue(
                new Error("deadlock"),
            );

            expect(await service.recordSearch(USER, QUERY)).toBeNull();
            expect(logger.warn).toHaveBeenCalled();
        });
    });

    describe("listRecent", () => {
        it("lists the latest searches of the user", async () => {
            const stored = buildStoredSearch("search-1");
            const { service, searchHistoryRepository } = createService([
                stored,
            ]);

            const result = await service.listRecent(USER);

            expect(searchHistoryRepository.findByUser).toHaveBeenCalledWith(
                USER.id,
                { take: MAX_RECENT_SEARCHES },
            );
            expect(result).toEqual({
                items: [
                    {
                        id: "search-1",
                        destination: "Santos, SP",
                        checkIn: "2027-01-10",
                        checkOut: "2027-01-12",
                        guests: 2,
                        filters: {
                            ...FILTERS,
                            city: "Santos",
                            state: "SP",
                            children: 0,
                        },
                        createdAt: stored.createdAt,
                    },
                ],
            });
        });
    });
});
