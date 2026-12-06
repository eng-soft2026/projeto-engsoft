export const RELEVANCE_WEIGHTS = Object.freeze({
    rating: 0.35,
    stays: 0.3,
    ctr: 0.2,
    favorites: 0.15,
});

const MAX_RATING = 5;

function toCount(value) {
    const count = Number(value);
    return Number.isFinite(count) && count > 0 ? count : 0;
}

function clampToUnitInterval(value) {
    if (!Number.isFinite(value) || value <= 0) {
        return 0;
    }
    return Math.min(value, 1);
}

export function calculateRatingScore(averageRating) {
    if (averageRating === null || averageRating === undefined) {
        return 0;
    }
    return clampToUnitInterval(Number(averageRating) / MAX_RATING);
}

export function calculateRateScore(count, impressions) {
    return clampToUnitInterval(
        toCount(count) / Math.max(toCount(impressions), 1),
    );
}

export function calculateStayScore(completedStays, maxCompletedStays) {
    const max = toCount(maxCompletedStays);
    if (max === 0) {
        return 0;
    }
    return clampToUnitInterval(
        Math.log1p(toCount(completedStays)) / Math.log1p(max),
    );
}

export function calculateRelevance(
    {
        averageRating = null,
        completedStays = 0,
        impressions = 0,
        clicks = 0,
        favorites = 0,
    } = {},
    { maxCompletedStays = 0 } = {},
) {
    return (
        calculateRatingScore(averageRating) * RELEVANCE_WEIGHTS.rating +
        calculateStayScore(completedStays, maxCompletedStays) *
            RELEVANCE_WEIGHTS.stays +
        calculateRateScore(clicks, impressions) * RELEVANCE_WEIGHTS.ctr +
        calculateRateScore(favorites, impressions) * RELEVANCE_WEIGHTS.favorites
    );
}
