import { z } from "zod";
import {
    calendarDateToDate,
    isValidCalendarDate,
} from "../utils/calendar-date.js";

export const MANAGER_DASHBOARD_MAX_PERIOD_DAYS = 366;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function createPeriodDateSchema(label) {
    return z
        .string({ error: `Informe a data ${label} do período.` })
        .trim()
        .refine(isValidCalendarDate, {
            error: `Data ${label} do período inválida. Use o formato AAAA-MM-DD.`,
        })
        .optional();
}

function countPeriodDays({ from, to }) {
    return (
        (calendarDateToDate(to).getTime() -
            calendarDateToDate(from).getTime()) /
        MS_PER_DAY
    );
}

export const analyticsPeriodQuerySchema = z
    .object({
        from: createPeriodDateSchema("inicial"),
        to: createPeriodDateSchema("final"),
    })
    .refine(({ from, to }) => Boolean(from) === Boolean(to), {
        error: "Informe as datas inicial e final do período.",
        path: ["to"],
    })
    .refine(({ from, to }) => !from || !to || from < to, {
        error: "A data final deve ser posterior à data inicial.",
        path: ["to"],
    })
    .refine(
        ({ from, to }) =>
            !from ||
            !to ||
            from >= to ||
            countPeriodDays({ from, to }) <= MANAGER_DASHBOARD_MAX_PERIOD_DAYS,
        {
            error: `O período deve ter no máximo ${MANAGER_DASHBOARD_MAX_PERIOD_DAYS} dias.`,
            path: ["to"],
        },
    );

export const managerDashboardQuerySchema =
    analyticsPeriodQuerySchema.safeExtend({
        hotelId: z
            .uuid({ error: "Identificador de hotel inválido." })
            .optional(),
        unitId: z
            .uuid({ error: "Identificador de unidade inválido." })
            .optional(),
        roomTypeId: z
            .uuid({ error: "Identificador de tipo de acomodação inválido." })
            .optional(),
    });
