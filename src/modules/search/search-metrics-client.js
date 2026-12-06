export const SEARCH_IMPRESSIONS_PATH = "/api/search/impressions";
export const SEARCH_CLICKS_PATH = "/api/search/clicks";

function buildMetricBody(payload, searchId) {
    return searchId ? { ...payload, searchId } : payload;
}

export function createSearchMetricsClient({
    fetchImpl = (...args) => globalThis.fetch(...args),
} = {}) {
    function send(path, body) {
        try {
            Promise.resolve(
                fetchImpl(path, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    keepalive: true,
                    body: JSON.stringify(body),
                }),
            ).catch(() => {});
        } catch {
            return;
        }
    }

    function recordImpressions(unitIds, searchId) {
        if (unitIds.length === 0) {
            return;
        }
        send(SEARCH_IMPRESSIONS_PATH, buildMetricBody({ unitIds }, searchId));
    }

    function recordClick(unitId, searchId) {
        send(SEARCH_CLICKS_PATH, buildMetricBody({ unitId }, searchId));
    }

    return Object.freeze({ recordImpressions, recordClick });
}

export const searchMetricsClient = createSearchMetricsClient();
