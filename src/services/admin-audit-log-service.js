import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { USER_ROLES } from "../constants/user-roles.js";
import { ForbiddenError } from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { auditLogRepository as defaultAuditLogRepository } from "../repositories/audit-log-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    zonedDateTimeToDate,
} from "../utils/calendar-date.js";

const START_OF_DAY = "00:00";
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function assertAdmin(user) {
    if (user.role !== USER_ROLES.ADMIN) {
        throw new ForbiddenError(
            "Você não tem permissão para acessar este recurso.",
        );
    }
}

function getNextCalendarDate(calendarDate) {
    const nextDay = calendarDateToDate(calendarDate).getTime();
    return dateToCalendarDate(new Date(nextDay + MILLISECONDS_PER_DAY));
}

function getStartOfBusinessDay(calendarDate) {
    return zonedDateTimeToDate(calendarDate, START_OF_DAY, BUSINESS_TIME_ZONE);
}

function toAuditLogView({ user, ...row }) {
    return { ...row, actor: user ?? null };
}

export function buildAuditLogFilters({
    actor,
    action,
    entity,
    entityId,
    result,
    requestId,
    from,
    to,
} = {}) {
    return {
        userId: actor,
        action,
        entityType: entity,
        entityId,
        result,
        requestId,
        createdFrom: from ? getStartOfBusinessDay(from) : undefined,
        createdBefore: to
            ? getStartOfBusinessDay(getNextCalendarDate(to))
            : undefined,
    };
}

export function createAdminAuditLogService({ auditLogRepository }) {
    async function listAuditLogs(
        admin,
        { page = 1, pageSize = DEFAULT_PAGE_SIZE, ...query } = {},
    ) {
        assertAdmin(admin);
        const filters = buildAuditLogFilters(query);
        const skipTake = getSkipTake({ page, pageSize });
        const [rows, total] = await Promise.all([
            auditLogRepository.listForAdmin({ ...filters, ...skipTake }),
            auditLogRepository.countForAdmin(filters),
        ]);
        return {
            items: rows.map(toAuditLogView),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    return Object.freeze({ listAuditLogs });
}

export const adminAuditLogService = createAdminAuditLogService({
    auditLogRepository: defaultAuditLogRepository,
});
