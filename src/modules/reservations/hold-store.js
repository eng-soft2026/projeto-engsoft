import { RESERVATION_HOLD } from "../../constants/reservation-hold.js";
import { getRedis as defaultGetRedis } from "../../lib/redis.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
} from "../../utils/calendar-date.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const ACQUIRE_SCRIPT = `
for i = 2, #KEYS do
    if redis.call("EXISTS", KEYS[i]) == 1 then
        return 0
    end
end
for i = 2, #KEYS do
    redis.call("SET", KEYS[i], ARGV[1], "EX", ARGV[2])
end
redis.call("SET", KEYS[1], ARGV[3], "EX", ARGV[2])
return 1
`;

const RELEASE_SCRIPT = `
local released = 0
for i = 2, #KEYS do
    if redis.call("GET", KEYS[i]) == ARGV[1] then
        redis.call("DEL", KEYS[i])
        released = released + 1
    end
end
redis.call("DEL", KEYS[1])
return released
`;

export function listNights(checkIn, checkOut) {
    const nights = [];
    const end = calendarDateToDate(checkOut).getTime();
    for (
        let time = calendarDateToDate(checkIn).getTime();
        time < end;
        time += MS_PER_DAY
    ) {
        nights.push(dateToCalendarDate(new Date(time)));
    }
    return nights;
}

export function buildHoldKey(holdId) {
    return `${RESERVATION_HOLD.holdKeyPrefix}:${holdId}`;
}

export function buildNightKeys({ roomIds, checkIn, checkOut }) {
    const nights = listNights(checkIn, checkOut);
    return roomIds.flatMap((roomId) =>
        nights.map(
            (night) => `${RESERVATION_HOLD.nightKeyPrefix}:${roomId}:${night}`,
        ),
    );
}

function buildKeys(hold) {
    return [buildHoldKey(hold.id), ...buildNightKeys(hold)];
}

export function createRedisHoldStore({ getRedis = defaultGetRedis } = {}) {
    async function acquire(hold, ttlSeconds) {
        const redis = await getRedis();
        const result = await redis.eval(ACQUIRE_SCRIPT, {
            keys: buildKeys(hold),
            arguments: [hold.id, String(ttlSeconds), JSON.stringify(hold)],
        });
        return result === 1;
    }

    async function find(holdId) {
        const redis = await getRedis();
        const value = await redis.get(buildHoldKey(holdId));
        return value ? JSON.parse(value) : null;
    }

    async function release(hold) {
        const redis = await getRedis();
        await redis.eval(RELEASE_SCRIPT, {
            keys: buildKeys(hold),
            arguments: [hold.id],
        });
    }

    return Object.freeze({ acquire, find, release });
}

export const redisHoldStore = createRedisHoldStore();
