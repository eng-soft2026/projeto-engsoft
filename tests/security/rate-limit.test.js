import { beforeEach, describe, expect, it, vi } from "vitest";
import { GEOCODING_RATE_LIMIT } from "../../src/constants/geocoding.js";
import { LOGIN_RATE_LIMIT } from "../../src/constants/login-rate-limit.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { createRateLimiter } from "../../src/lib/rate-limiter.js";
import { jsonError } from "../../src/lib/route-response.js";
import { createCredentialsAuthorizer } from "../../src/modules/auth/auth-config.js";
import { LoginRateLimitedError } from "../../src/modules/auth/login-rate-limit.js";
import { createGeocodingService } from "../../src/modules/maps/geocoding-service.js";
import { createFakeClock } from "../helpers/factories/index.js";
import { createFakeRedis } from "../helpers/fake-redis.js";

const CREDENTIALS = Object.freeze({
    email: "ana@example.com",
    password: "senha-errada1",
});
const SESSION_USER = Object.freeze({
    id: "user-1",
    name: "Ana",
    email: "ana@example.com",
    role: "CUSTOMER",
});
const ADDRESS = Object.freeze({
    zipCode: "01001000",
    street: "Praça da Sé",
    number: "100",
    complement: null,
    neighborhood: "Sé",
    city: "São Paulo",
    state: "SP",
});

function createFakeLogger() {
    return { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

function createLoginRequest(ipAddress = "203.0.113.7") {
    return new Request("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "x-forwarded-for": ipAddress },
    });
}

describe("login brute force is throttled", () => {
    let redis;
    let authService;
    let authorize;

    beforeEach(() => {
        const clock = createFakeClock();
        redis = createFakeRedis({ now: clock.now });
        authService = { verifyCredentials: vi.fn().mockResolvedValue(null) };
        authorize = createCredentialsAuthorizer({
            authService,
            rateLimiter: createRateLimiter({
                ...LOGIN_RATE_LIMIT,
                getRedis: async () => redis,
                logger: createFakeLogger(),
            }),
        });
    });

    async function failMaxAttempts() {
        for (
            let attempt = 0;
            attempt < LOGIN_RATE_LIMIT.maxAttempts;
            attempt += 1
        ) {
            expect(
                await authorize(CREDENTIALS, createLoginRequest()),
            ).toBeNull();
        }
    }

    it("blocks the next attempt, even with the right password", async () => {
        await failMaxAttempts();
        authService.verifyCredentials.mockResolvedValue(SESSION_USER);

        const error = await authorize(CREDENTIALS, createLoginRequest()).catch(
            (caught) => caught,
        );

        expect(error).toBeInstanceOf(LoginRateLimitedError);
        expect(error.retryAfterSeconds).toBe(LOGIN_RATE_LIMIT.windowSeconds);
        expect(authService.verifyCredentials).toHaveBeenCalledTimes(
            LOGIN_RATE_LIMIT.maxAttempts,
        );
    });

    it("keeps the e-mail out of the Redis key", async () => {
        await failMaxAttempts();

        expect(redis.keys().join(" ")).not.toContain(CREDENTIALS.email);
    });
});

describe("geocoding is throttled per user", () => {
    it("answers 429 with Retry-After once the user spends the window", async () => {
        const clock = createFakeClock();
        const redis = createFakeRedis({ now: clock.now });
        const getRedis = async () => redis;
        const gateway = {
            search: vi.fn().mockResolvedValue({
                latitude: "-23.5505199",
                longitude: "-46.6333094",
            }),
        };
        const service = createGeocodingService({
            gateway,
            getRedis,
            rateLimiter: createRateLimiter({
                ...GEOCODING_RATE_LIMIT,
                getRedis,
                logger: createFakeLogger(),
            }),
            logger: createFakeLogger(),
            sleep: async () => {},
        });
        const user = { id: "manager-1", role: "MANAGER" };

        for (let call = 0; call < GEOCODING_RATE_LIMIT.maxAttempts; call += 1) {
            await service.resolveAddress(user, ADDRESS);
        }
        const error = await service
            .resolveAddress(user, ADDRESS)
            .catch((caught) => caught);
        const response = jsonError(error);

        expect(response.status).toBe(429);
        expect(response.headers.get("Retry-After")).toBe(
            String(GEOCODING_RATE_LIMIT.windowSeconds),
        );
        expect((await response.json()).error.code).toBe(
            ERROR_CODES.RATE_LIMITED,
        );
        expect(gateway.search).toHaveBeenCalledTimes(1);
        await expect(
            service.resolveAddress(
                { id: "manager-2", role: "MANAGER" },
                ADDRESS,
            ),
        ).resolves.toBeDefined();
    });
});
