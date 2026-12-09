import { JOB_EXECUTION_STATUSES } from "../constants/job-execution.js";
import { jobExecutionRepository as defaultJobExecutionRepository } from "../repositories/job-execution-repository.js";

export const JOB_REPORT_RECENT_DEAD_LETTERED_LIMIT = 10;

const REPORT_STATUSES = Object.freeze(Object.values(JOB_EXECUTION_STATUSES));

const COLUMN_SEPARATOR = "  ";

function buildEmptyCounts() {
    return Object.fromEntries(REPORT_STATUSES.map((status) => [status, 0]));
}

function sumCounts(counts) {
    return Object.values(counts).reduce((total, count) => total + count, 0);
}

function buildTypeRows(groups) {
    const countsByType = new Map();
    for (const { type, status, _count } of groups) {
        const counts = countsByType.get(type) ?? buildEmptyCounts();
        counts[status] += _count._all;
        countsByType.set(type, counts);
    }
    return [...countsByType.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([type, counts]) => ({ type, counts, total: sumCounts(counts) }));
}

function buildTotals(rows) {
    const counts = buildEmptyCounts();
    for (const row of rows) {
        for (const status of REPORT_STATUSES) {
            counts[status] += row.counts[status];
        }
    }
    return { counts, total: sumCounts(counts) };
}

function toDeadLetteredItem(job) {
    return {
        id: job.id,
        type: job.type,
        attempts: job.attempts,
        lastError: job.lastError,
        correlationId: job.correlationId,
        createdAt: job.createdAt,
    };
}

function formatTable(rows) {
    const widths = rows[0].map((_, column) =>
        Math.max(...rows.map((row) => String(row[column]).length)),
    );
    return rows.map((row) =>
        row
            .map((cell, column) =>
                column === 0
                    ? String(cell).padEnd(widths[column])
                    : String(cell).padStart(widths[column]),
            )
            .join(COLUMN_SEPARATOR)
            .trimEnd(),
    );
}

function formatDeadLetteredItem(item) {
    const createdAt = new Date(item.createdAt).toISOString();
    return `- ${item.id} ${item.type} attempts=${item.attempts} correlationId=${item.correlationId} createdAt=${createdAt}: ${item.lastError ?? "(no error)"}`;
}

export function formatJobReport(report) {
    const header = ["TYPE", ...REPORT_STATUSES, "TOTAL"];
    const rows = report.types.map(({ type, counts, total }) => [
        type,
        ...REPORT_STATUSES.map((status) => counts[status]),
        total,
    ]);
    const totalRow = [
        "ALL",
        ...REPORT_STATUSES.map((status) => report.totals.counts[status]),
        report.totals.total,
    ];
    const deadLettered =
        report.totals.counts[JOB_EXECUTION_STATUSES.DEAD_LETTERED];
    const lines = [
        `Job report from JOB_EXECUTION at ${report.generatedAt.toISOString()}`,
        "",
        ...formatTable([header, ...rows, totalRow]),
        "",
        `Dead-lettered jobs: ${deadLettered}`,
        ...report.recentDeadLettered.map(formatDeadLetteredItem),
    ];
    return `${lines.join("\n")}\n`;
}

export function createJobReportService({
    jobExecutionRepository = defaultJobExecutionRepository,
    clock = () => new Date(),
} = {}) {
    return Object.freeze({
        async buildReport({
            recentLimit = JOB_REPORT_RECENT_DEAD_LETTERED_LIMIT,
        } = {}) {
            const [groups, recentDeadLettered] = await Promise.all([
                jobExecutionRepository.groupByTypeAndStatus(),
                jobExecutionRepository.listForAdmin({
                    status: JOB_EXECUTION_STATUSES.DEAD_LETTERED,
                    skip: 0,
                    take: recentLimit,
                }),
            ]);
            const types = buildTypeRows(groups);
            return {
                generatedAt: clock(),
                types,
                totals: buildTotals(types),
                recentDeadLettered: recentDeadLettered.map(toDeadLetteredItem),
            };
        },
    });
}

export const jobReportService = createJobReportService();
