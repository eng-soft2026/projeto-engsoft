import { describe, expect, it, vi } from "vitest";
import {
    SEARCH_CLICKS_PATH,
    SEARCH_IMPRESSIONS_PATH,
    createSearchMetricsClient,
} from "../../../src/modules/search/search-metrics-client.js";

const UNIT_ID = "3f1c2a4e-8b7d-4c6a-9e21-5d0b7a1c9f33";
const SEARCH_ID = "7a2b9c1d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

function readBody(fetchImpl) {
    return JSON.parse(fetchImpl.mock.calls[0][1].body);
}

describe("createSearchMetricsClient", () => {
    it("posts the impressions batch with keepalive", () => {
        const fetchImpl = vi.fn().mockResolvedValue({ ok: true });
        const client = createSearchMetricsClient({ fetchImpl });

        client.recordImpressions([UNIT_ID], SEARCH_ID);

        expect(fetchImpl).toHaveBeenCalledWith(
            SEARCH_IMPRESSIONS_PATH,
            expect.objectContaining({ method: "POST", keepalive: true }),
        );
        expect(readBody(fetchImpl)).toEqual({
            unitIds: [UNIT_ID],
            searchId: SEARCH_ID,
        });
    });

    it("skips an empty batch", () => {
        const fetchImpl = vi.fn();
        const client = createSearchMetricsClient({ fetchImpl });

        client.recordImpressions([], SEARCH_ID);

        expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("posts a click without searchId when there is none", () => {
        const fetchImpl = vi.fn().mockResolvedValue({ ok: true });
        const client = createSearchMetricsClient({ fetchImpl });

        client.recordClick(UNIT_ID, null);

        expect(fetchImpl.mock.calls[0][0]).toBe(SEARCH_CLICKS_PATH);
        expect(readBody(fetchImpl)).toEqual({ unitId: UNIT_ID });
    });

    it("swallows network failures", async () => {
        const fetchImpl = vi.fn().mockRejectedValue(new Error("offline"));
        const client = createSearchMetricsClient({ fetchImpl });

        expect(() => client.recordClick(UNIT_ID, null)).not.toThrow();
        await Promise.resolve();
    });

    it("swallows synchronous failures", () => {
        const fetchImpl = vi.fn(() => {
            throw new TypeError("blocked");
        });
        const client = createSearchMetricsClient({ fetchImpl });

        expect(() => client.recordImpressions([UNIT_ID], null)).not.toThrow();
    });
});
