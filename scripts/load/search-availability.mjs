import { performance } from "node:perf_hooks";

class LoadFailure extends Error {}

const BASE_URL = process.env.LOAD_BASE_URL ?? "http://localhost:3000";
const DURATION_SECONDS = readPositiveInteger("LOAD_DURATION_SECONDS", 30);
const CONNECTIONS = readPositiveInteger("LOAD_CONNECTIONS", 10);
const WARMUP_REQUESTS = readPositiveInteger("LOAD_WARMUP_REQUESTS", 20);
const BUDGETS_MS = Object.freeze({
    search: readPositiveInteger("LOAD_SEARCH_P95_MS", 300),
    availability: readPositiveInteger("LOAD_AVAILABILITY_P95_MS", 200),
});
const MAX_ERROR_RATE = 0;
const STAY_OFFSET_DAYS = 30;
const STAY_NIGHTS = 3;

function readPositiveInteger(name, fallback) {
    const raw = process.env[name];
    if (raw === undefined || raw === "") {
        return fallback;
    }
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) {
        throw new LoadFailure(`${name} must be a positive integer`);
    }
    return value;
}

function formatCalendarDate(date) {
    return date.toISOString().slice(0, 10);
}

function buildStayDates() {
    const checkIn = new Date();
    checkIn.setUTCDate(checkIn.getUTCDate() + STAY_OFFSET_DAYS);
    const checkOut = new Date(checkIn);
    checkOut.setUTCDate(checkOut.getUTCDate() + STAY_NIGHTS);
    return {
        checkIn: formatCalendarDate(checkIn),
        checkOut: formatCalendarDate(checkOut),
    };
}

function buildPath(pathname, params) {
    const query = new URLSearchParams(params).toString();
    return query === "" ? pathname : `${pathname}?${query}`;
}

async function requestJson(path) {
    const response = await fetch(`${BASE_URL}${path}`);
    const body = await response.json().catch(() => null);
    return { status: response.status, body };
}

async function discoverUnitIds(stay) {
    const { status, body } = await requestJson(
        buildPath("/api/search", { ...stay, pageSize: "50" }),
    );
    if (status !== 200 || !body?.success) {
        throw new LoadFailure(`unit discovery answered ${status}`);
    }
    const unitIds = body.data.items.map((item) => item.unitId);
    if (unitIds.length === 0) {
        throw new LoadFailure("no unit found; run npm run db:seed:demo");
    }
    return unitIds;
}

function buildScenarios(stay, unitIds) {
    const searchScenarios = [
        { name: "search: no filter", params: {} },
        { name: "search: city", params: { city: "São Paulo" } },
        { name: "search: state", params: { state: "RJ" } },
        { name: "search: text", params: { q: "Demo" } },
        {
            name: "search: dates and guests",
            params: { ...stay, adults: "2", children: "1", rooms: "1" },
        },
    ].map((scenario) => ({
        ...scenario,
        group: "search",
        paths: [buildPath("/api/search", scenario.params)],
    }));
    const availabilityScenario = {
        name: "availability: unit, dates and guests",
        group: "availability",
        paths: unitIds.map((unitId) =>
            buildPath("/api/availability", { unitId, ...stay, guests: "2" }),
        ),
    };
    return [...searchScenarios, availabilityScenario];
}

async function timeRequest(path) {
    const startedAt = performance.now();
    try {
        const response = await fetch(`${BASE_URL}${path}`);
        await response.arrayBuffer();
        return {
            latencyMs: performance.now() - startedAt,
            isError: response.status !== 200,
        };
    } catch {
        return { latencyMs: performance.now() - startedAt, isError: true };
    }
}

async function warmUp(scenario) {
    for (let index = 0; index < WARMUP_REQUESTS; index += 1) {
        await timeRequest(scenario.paths[index % scenario.paths.length]);
    }
}

async function runWorker(scenario, deadline, samples, offset) {
    let index = offset;
    while (performance.now() < deadline) {
        const path = scenario.paths[index % scenario.paths.length];
        samples.push(await timeRequest(path));
        index += 1;
    }
}

function calculatePercentile(sortedLatencies, percentile) {
    const rank = Math.ceil((percentile / 100) * sortedLatencies.length);
    return sortedLatencies[Math.max(rank - 1, 0)];
}

function summarize(scenario, samples, elapsedSeconds) {
    const latencies = samples
        .map((sample) => sample.latencyMs)
        .sort((left, right) => left - right);
    const errorCount = samples.filter((sample) => sample.isError).length;
    const p95 = calculatePercentile(latencies, 95);
    const errorRate = errorCount / samples.length;
    const budget = BUDGETS_MS[scenario.group];
    return {
        scenario: scenario.name,
        requests: samples.length,
        reqPerSecond: (samples.length / elapsedSeconds).toFixed(1),
        p50Ms: calculatePercentile(latencies, 50).toFixed(1),
        p95Ms: p95.toFixed(1),
        p99Ms: calculatePercentile(latencies, 99).toFixed(1),
        maxMs: latencies.at(-1).toFixed(1),
        errorRate: `${(errorRate * 100).toFixed(2)}%`,
        budgetMs: budget,
        isWithinBudget: p95 <= budget && errorRate <= MAX_ERROR_RATE,
    };
}

async function runScenario(scenario) {
    await warmUp(scenario);
    const samples = [];
    const startedAt = performance.now();
    const deadline = startedAt + DURATION_SECONDS * 1000;
    await Promise.all(
        Array.from({ length: CONNECTIONS }, (_, offset) =>
            runWorker(scenario, deadline, samples, offset),
        ),
    );
    const elapsedSeconds = (performance.now() - startedAt) / 1000;
    return summarize(scenario, samples, elapsedSeconds);
}

try {
    console.log(
        `Load test against ${BASE_URL}: ${CONNECTIONS} connections, ${DURATION_SECONDS} s per scenario.`,
    );
    const stay = buildStayDates();
    const unitIds = await discoverUnitIds(stay);
    const results = [];
    for (const scenario of buildScenarios(stay, unitIds)) {
        const result = await runScenario(scenario);
        console.log(
            `${result.isWithinBudget ? "PASS" : "FAIL"} ${result.scenario}: p95 ${result.p95Ms} ms (budget ${result.budgetMs} ms), errors ${result.errorRate}`,
        );
        results.push(result);
    }
    console.table(results);
    if (results.some((result) => !result.isWithinBudget)) {
        throw new LoadFailure("at least one scenario exceeded its budget");
    }
    console.log("Load test passed.");
} catch (error) {
    const message =
        error instanceof LoadFailure
            ? error.message
            : `unexpected error: ${error.name}`;
    console.error(`FAIL ${message}`);
    process.exit(1);
}
