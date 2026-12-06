import { beforeEach, describe, expect, it } from "vitest";
import { getRedis } from "../../src/lib/redis.js";
import {
    buildHoldKey,
    buildNightKeys,
    createRedisHoldStore,
} from "../../src/modules/reservations/hold-store.js";
import { flushRedis } from "./helpers/redis.js";

const TTL_SECONDS = 900;
const ROOM_A = "11111111-1111-4111-8111-111111111111";
const ROOM_B = "22222222-2222-4222-8222-222222222222";

let holdSequence = 0;

function buildHold(overrides = {}) {
    holdSequence += 1;
    return {
        id: `hold-${holdSequence}`,
        userId: "customer-1",
        unitId: "unit-1",
        roomIds: [ROOM_A],
        checkIn: "2027-03-10",
        checkOut: "2027-03-12",
        expiresAt: "2027-03-01T12:15:00.000Z",
        ...overrides,
    };
}

async function readKeys() {
    const redis = await getRedis();
    return (await redis.keys("reservation-hold*")).sort();
}

describe("Redis hold store (real Redis)", () => {
    const store = createRedisHoldStore();

    beforeEach(async () => {
        await flushRedis();
    });

    it("stores the hold and its night keys with the TTL", async () => {
        const hold = buildHold();

        await expect(store.acquire(hold, TTL_SECONDS)).resolves.toBe(true);

        const redis = await getRedis();
        expect(await readKeys()).toEqual(
            [buildHoldKey(hold.id), ...buildNightKeys(hold)].sort(),
        );
        const ttl = await redis.ttl(buildNightKeys(hold)[0]);
        expect(ttl).toBeGreaterThan(TTL_SECONDS - 5);
        expect(ttl).toBeLessThanOrEqual(TTL_SECONDS);
        await expect(store.find(hold.id)).resolves.toEqual(hold);
    });

    it("lets exactly one of many concurrent holds win the same room", async () => {
        const holds = Array.from({ length: 10 }, () =>
            buildHold({ checkIn: "2027-03-11", checkOut: "2027-03-14" }),
        );

        const results = await Promise.all(
            holds.map((hold) => store.acquire(hold, TTL_SECONDS)),
        );

        expect(results.filter(Boolean)).toHaveLength(1);
        const winner = holds[results.indexOf(true)];
        expect(await readKeys()).toEqual(
            [buildHoldKey(winner.id), ...buildNightKeys(winner)].sort(),
        );
    });

    it("leaves no key behind when one room of the request is taken", async () => {
        const first = buildHold({ roomIds: [ROOM_B] });
        await store.acquire(first, TTL_SECONDS);

        const second = buildHold({ roomIds: [ROOM_A, ROOM_B] });
        await expect(store.acquire(second, TTL_SECONDS)).resolves.toBe(false);

        expect(await readKeys()).toEqual(
            [buildHoldKey(first.id), ...buildNightKeys(first)].sort(),
        );
    });

    it("allows back-to-back stays on the same room", async () => {
        await store.acquire(buildHold(), TTL_SECONDS);

        await expect(
            store.acquire(
                buildHold({ checkIn: "2027-03-12", checkOut: "2027-03-13" }),
                TTL_SECONDS,
            ),
        ).resolves.toBe(true);
    });

    it("releases its own keys and never the keys of a newer hold", async () => {
        const hold = buildHold();
        await store.acquire(hold, TTL_SECONDS);
        await store.release(hold);
        const newer = buildHold();
        await store.acquire(newer, TTL_SECONDS);

        await store.release(hold);

        expect(await readKeys()).toEqual(
            [buildHoldKey(newer.id), ...buildNightKeys(newer)].sort(),
        );
        await expect(store.find(hold.id)).resolves.toBeNull();
    });
});
