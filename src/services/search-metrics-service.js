import {
    SEARCH_CLICK_RATE_LIMIT,
    SEARCH_IMPRESSION_RATE_LIMIT,
} from "../constants/search-metrics.js";
import { ERROR_CODES, NotFoundError, RateLimitError } from "../lib/errors.js";
import { createRateLimiter } from "../lib/rate-limiter.js";
import { searchMetricsRepository as defaultSearchMetricsRepository } from "../repositories/search-metrics-repository.js";

export const UNKNOWN_IP_ADDRESS = "unknown";
export const SEARCH_METRICS_RATE_LIMITED_MESSAGE =
    "Muitas requisições. Tente novamente em instantes.";

function createUnitNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.UNIT_NOT_FOUND,
        "Unidade não encontrada.",
    );
}

function buildRateLimitKey(ipAddress) {
    return ipAddress || UNKNOWN_IP_ADDRESS;
}

export function createSearchMetricsService({
    searchMetricsRepository = defaultSearchMetricsRepository,
    impressionRateLimiter = createRateLimiter(SEARCH_IMPRESSION_RATE_LIMIT),
    clickRateLimiter = createRateLimiter(SEARCH_CLICK_RATE_LIMIT),
} = {}) {
    async function consumeRateLimit(rateLimiter, ipAddress) {
        const key = buildRateLimitKey(ipAddress);
        const { isLimited, retryAfterSeconds } = await rateLimiter.check(key);
        if (isLimited) {
            throw new RateLimitError(
                SEARCH_METRICS_RATE_LIMITED_MESSAGE,
                retryAfterSeconds,
            );
        }
        await rateLimiter.recordFailure(key);
    }

    async function resolveSearchId(searchId, user) {
        if (!searchId || !user) {
            return null;
        }
        const ownerId =
            await searchMetricsRepository.findSearchOwnerId(searchId);
        return ownerId === user.id ? searchId : null;
    }

    async function recordImpressions(
        { unitIds, searchId },
        { user = null, ipAddress = null } = {},
    ) {
        await consumeRateLimit(impressionRateLimiter, ipAddress);
        const publicUnitIds =
            await searchMetricsRepository.findPublicUnitIds(unitIds);
        if (publicUnitIds.length === 0) {
            return { recorded: 0 };
        }
        const ownedSearchId = await resolveSearchId(searchId, user);
        const rows = publicUnitIds.map((unitId) => ({
            unitId,
            userId: user?.id ?? null,
            searchId: ownedSearchId,
        }));
        const recorded = await searchMetricsRepository.createImpressions(rows);
        return { recorded };
    }

    async function recordClick(
        { unitId, searchId },
        { user = null, ipAddress = null } = {},
    ) {
        await consumeRateLimit(clickRateLimiter, ipAddress);
        const [publicUnitId] = await searchMetricsRepository.findPublicUnitIds([
            unitId,
        ]);
        if (!publicUnitId) {
            throw createUnitNotFoundError();
        }
        const ownedSearchId = await resolveSearchId(searchId, user);
        await searchMetricsRepository.createClick({
            unitId: publicUnitId,
            userId: user?.id ?? null,
            searchId: ownedSearchId,
        });
        return { recorded: 1 };
    }

    return Object.freeze({ recordImpressions, recordClick });
}

export const searchMetricsService = createSearchMetricsService();
