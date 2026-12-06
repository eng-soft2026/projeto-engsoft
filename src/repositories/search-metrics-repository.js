import { getPrisma } from "../lib/prisma.js";
import { PUBLIC_UNIT_WHERE } from "./public-catalog-repository.js";

export function createSearchMetricsRepository(getClient = getPrisma) {
    return Object.freeze({
        async findPublicUnitIds(unitIds, client = getClient()) {
            const units = await client.hotelUnit.findMany({
                where: { ...PUBLIC_UNIT_WHERE, id: { in: unitIds } },
                select: { id: true },
            });
            return units.map(({ id }) => id);
        },

        async findSearchOwnerId(searchId, client = getClient()) {
            const search = await client.searchHistory.findUnique({
                where: { id: searchId },
                select: { userId: true },
            });
            return search?.userId ?? null;
        },

        async createImpressions(rows, client = getClient()) {
            const { count } = await client.searchImpression.createMany({
                data: rows,
            });
            return count;
        },

        createClick(row, client = getClient()) {
            return client.searchClick.create({
                data: row,
                select: { id: true },
            });
        },
    });
}

export const searchMetricsRepository = createSearchMetricsRepository();
