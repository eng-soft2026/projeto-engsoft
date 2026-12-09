import {
    DEFAULT_ADMIN_JOB_STATUS_FILTER,
    JOB_EXECUTION_STATUSES,
} from "../../constants/job-execution.js";
import { BUSINESS_TIME_ZONE } from "../../constants/time-zone.js";
import { JOB_QUEUE_NAMES } from "./job-queues.js";

const ADMIN_JOB_STATUS_FILTER_LABELS = Object.freeze({
    failed: "Falha definitiva",
    retrying: "Aguardando nova tentativa",
});

const JOB_STATUS_LABELS = Object.freeze({
    [JOB_EXECUTION_STATUSES.PENDING]: "Pendente",
    [JOB_EXECUTION_STATUSES.PROCESSING]: "Em execução",
    [JOB_EXECUTION_STATUSES.COMPLETED]: "Concluído",
    [JOB_EXECUTION_STATUSES.RETRY_SCHEDULED]: "Aguardando nova tentativa",
    [JOB_EXECUTION_STATUSES.DEAD_LETTERED]: "Falha definitiva",
});

const JOB_STATUS_TONES = Object.freeze({
    [JOB_EXECUTION_STATUSES.COMPLETED]: "success",
    [JOB_EXECUTION_STATUSES.RETRY_SCHEDULED]: "warning",
    [JOB_EXECUTION_STATUSES.DEAD_LETTERED]: "danger",
});

const JOB_DATE_TIME_FORMAT = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: BUSINESS_TIME_ZONE,
});

export const ADMIN_JOB_STATUS_OPTIONS = Object.freeze(
    Object.entries(ADMIN_JOB_STATUS_FILTER_LABELS).map(([value, label]) => ({
        value,
        label,
    })),
);

export const ADMIN_JOB_TYPE_OPTIONS = Object.freeze(
    JOB_QUEUE_NAMES.map((type) => ({ value: type, label: type })),
);

export const DEFAULT_ADMIN_JOB_STATUS = DEFAULT_ADMIN_JOB_STATUS_FILTER;

export function getJobStatusLabel(status) {
    return JOB_STATUS_LABELS[status] ?? status;
}

export function getJobStatusTone(status) {
    return JOB_STATUS_TONES[status] ?? "neutral";
}

export function isJobRequeueable(job) {
    return job.status === JOB_EXECUTION_STATUSES.DEAD_LETTERED;
}

export function formatJobDateTime(value) {
    if (!value) {
        return null;
    }
    return JOB_DATE_TIME_FORMAT.format(new Date(value));
}
