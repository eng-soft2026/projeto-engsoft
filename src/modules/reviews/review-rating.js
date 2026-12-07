export const EMPTY_RATING = Object.freeze({ average: null, count: 0 });

const RATING_DECIMAL_FACTOR = 10;

export function roundRatingAverage(value) {
    return (
        Math.round(Number(value) * RATING_DECIMAL_FACTOR) /
        RATING_DECIMAL_FACTOR
    );
}

export function presentRatingSummary({ total, count }) {
    if (!count) {
        return { ...EMPTY_RATING };
    }
    return { average: roundRatingAverage(total / count), count };
}

export function presentAggregateRating(aggregate) {
    const count = aggregate?._count?._all ?? 0;
    const average = aggregate?._avg?.overallScore;
    if (!count || average === null || average === undefined) {
        return { ...EMPTY_RATING };
    }
    return { average: roundRatingAverage(average), count };
}

export function summarizeRatingsByKey(entries) {
    const totals = new Map();
    for (const { key, score } of entries) {
        const current = totals.get(key) ?? { total: 0, count: 0 };
        totals.set(key, {
            total: current.total + score,
            count: current.count + 1,
        });
    }
    return new Map(
        [...totals].map(([key, summary]) => [
            key,
            presentRatingSummary(summary),
        ]),
    );
}
