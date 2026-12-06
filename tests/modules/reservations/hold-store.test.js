import { describe, expect, it, vi } from "vitest";
import {
    buildHoldKey,
    buildNightKeys,
    createRedisHoldStore,
    listNights,
} from "../../../src/modules/reservations/hold-store.js";

const HOLD = Object.freeze({
    id: "33333333-3333-4333-8333-333333333333",
    userId: "customer-1",
    unitId: "unit-1",
    roomIds: ["room-a", "room-b"],
    checkIn: "2026-12-31",
    checkOut: "2027-01-02",
    expiresAt: "2026-12-02T15:15:00.000Z",
});

function createStore(redis) {
    return createRedisHoldStore({ getRedis: async () => redis });
}

describe("hold keys", () => {
    it("lists the nights of a stay across the year end", () => {
        expect(listNights("2026-12-31", "2027-01-02")).toEqual([
            "2026-12-31",
            "2027-01-01",
        ]);
    });

    it("builds one key per room and night", () => {
        expect(buildNightKeys(HOLD)).toEqual([
            "reservation-hold:room-a:2026-12-31",
            "reservation-hold:room-a:2027-01-01",
            "reservation-hold:room-b:2026-12-31",
            "reservation-hold:room-b:2027-01-01",
        ]);
        expect(buildHoldKey(HOLD.id)).toBe(`reservation-hold-id:${HOLD.id}`);
    });
});

describe("createRedisHoldStore", () => {
    it("acquires all keys in one script with the TTL", async () => {
        const redis = { eval: vi.fn().mockResolvedValue(1) };

        await expect(createStore(redis).acquire(HOLD, 900)).resolves.toBe(true);

        const [script, { keys, arguments: args }] = redis.eval.mock.calls[0];
        expect(script).toContain("EXISTS");
        expect(keys).toEqual([buildHoldKey(HOLD.id), ...buildNightKeys(HOLD)]);
        expect(args).toEqual([HOLD.id, "900", JSON.stringify(HOLD)]);
    });

    it("reports a lost race when the script refuses", async () => {
        const redis = { eval: vi.fn().mockResolvedValue(0) };

        await expect(createStore(redis).acquire(HOLD, 900)).resolves.toBe(
            false,
        );
    });

    it("reads the stored hold or null", async () => {
        const redis = {
            get: vi
                .fn()
                .mockResolvedValueOnce(JSON.stringify(HOLD))
                .mockResolvedValueOnce(null),
        };
        const store = createStore(redis);

        await expect(store.find(HOLD.id)).resolves.toEqual(HOLD);
        await expect(store.find(HOLD.id)).resolves.toBeNull();
        expect(redis.get).toHaveBeenCalledWith(buildHoldKey(HOLD.id));
    });

    it("releases only the keys owned by the hold", async () => {
        const redis = { eval: vi.fn().mockResolvedValue(4) };

        await createStore(redis).release(HOLD);

        const [script, { keys, arguments: args }] = redis.eval.mock.calls[0];
        expect(script).toContain("GET");
        expect(keys).toHaveLength(5);
        expect(args).toEqual([HOLD.id]);
    });
});
