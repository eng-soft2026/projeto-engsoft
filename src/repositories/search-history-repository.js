import { getPrisma } from "../lib/prisma.js";

const SEARCH_HISTORY_SELECT = Object.freeze({
    id: true,
    destination: true,
    checkIn: true,
    checkOut: true,
    guests: true,
    filters: true,
    createdAt: true,
});

export function createSearchHistoryRepository(getClient = getPrisma) {
    return Object.freeze({
        findByUser(userId, { take } = {}, client = getClient()) {
            return client.searchHistory.findMany({
                where: { userId },
                orderBy: [{ createdAt: "desc" }, { id: "desc" }],
                select: SEARCH_HISTORY_SELECT,
                ...(take ? { take } : {}),
            });
        },

        create(data, client = getClient()) {
            return client.searchHistory.create({
                data,
                select: { id: true },
            });
        },

        async detachMetrics(searchIds, client = getClient()) {
            await client.searchImpression.updateMany({
                where: { searchId: { in: searchIds } },
                data: { searchId: null },
            });
            await client.searchClick.updateMany({
                where: { searchId: { in: searchIds } },
                data: { searchId: null },
            });
        },

        async deleteMany(searchIds, client = getClient()) {
            const { count } = await client.searchHistory.deleteMany({
                where: { id: { in: searchIds } },
            });
            return count;
        },
    });
}

export const searchHistoryRepository = createSearchHistoryRepository();
