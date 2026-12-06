import {
    MAX_RECENT_SEARCHES,
    MAX_SEARCH_DESTINATION_LENGTH,
    SEARCH_FILTER_KEYS,
} from "../constants/search.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import { searchHistoryRepository as defaultSearchHistoryRepository } from "../repositories/search-history-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
} from "../utils/calendar-date.js";

export function buildSearchDestination({ q, neighborhood, city, state }) {
    return [q, neighborhood, city, state]
        .filter(Boolean)
        .join(", ")
        .slice(0, MAX_SEARCH_DESTINATION_LENGTH);
}

export function buildSearchFilters(source) {
    return Object.fromEntries(
        SEARCH_FILTER_KEYS.map((key) => [key, source?.[key] ?? null]),
    );
}

function buildFingerprint({ destination, checkIn, checkOut, guests, filters }) {
    return JSON.stringify([
        destination,
        checkIn,
        checkOut,
        guests,
        buildSearchFilters(filters),
    ]);
}

function presentRecentSearch(search) {
    return {
        id: search.id,
        destination: search.destination,
        checkIn: dateToCalendarDate(search.checkIn),
        checkOut: dateToCalendarDate(search.checkOut),
        guests: search.guests,
        filters: buildSearchFilters(search.filters),
        createdAt: search.createdAt,
    };
}

export function selectSearchesToDiscard(existing, entry) {
    const fingerprint = buildFingerprint(entry);
    const kept = [];
    const discarded = [];
    for (const search of existing.map(presentRecentSearch)) {
        const isDuplicate = buildFingerprint(search) === fingerprint;
        const hasRoom = kept.length < MAX_RECENT_SEARCHES - 1;
        if (!isDuplicate && hasRoom) {
            kept.push(search.id);
        } else {
            discarded.push(search.id);
        }
    }
    return discarded;
}

export function createSearchHistoryService({
    searchHistoryRepository = defaultSearchHistoryRepository,
    transactionRunner = defaultTransactionRunner,
    logger = defaultLogger,
} = {}) {
    function buildEntry(query) {
        return {
            destination: buildSearchDestination(query),
            checkIn: query.checkIn,
            checkOut: query.checkOut,
            guests: query.adults + query.children,
            filters: buildSearchFilters(query),
        };
    }

    async function saveEntry(userId, entry) {
        return transactionRunner.run(async (client) => {
            const existing = await searchHistoryRepository.findByUser(
                userId,
                {},
                client,
            );
            const discarded = selectSearchesToDiscard(existing, entry);
            if (discarded.length > 0) {
                await searchHistoryRepository.detachMetrics(discarded, client);
                await searchHistoryRepository.deleteMany(discarded, client);
            }
            return searchHistoryRepository.create(
                {
                    ...entry,
                    userId,
                    checkIn: calendarDateToDate(entry.checkIn),
                    checkOut: calendarDateToDate(entry.checkOut),
                },
                client,
            );
        });
    }

    async function recordSearch(user, query) {
        if (!user || !query.checkIn || !query.checkOut) {
            return null;
        }
        try {
            const { id } = await saveEntry(user.id, buildEntry(query));
            return id;
        } catch (error) {
            logger.warn("Search history write failed", {
                error: serializeError(error),
            });
            return null;
        }
    }

    async function listRecent(user) {
        const searches = await searchHistoryRepository.findByUser(user.id, {
            take: MAX_RECENT_SEARCHES,
        });
        return { items: searches.map(presentRecentSearch) };
    }

    return Object.freeze({ recordSearch, listRecent });
}

export const searchHistoryService = createSearchHistoryService();
