import { beforeEach, describe, expect, it } from "vitest";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { MAX_RECENT_SEARCHES } from "../../src/constants/search.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { searchHistoryService } from "../../src/services/search-history-service.js";
import { searchService } from "../../src/services/search-service.js";
import { calendarDateToDate } from "../../src/utils/calendar-date.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createDraftHotel,
    createManager,
    createRoom,
    createRoomType,
    createUnit,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const DEFAULT_QUERY = Object.freeze({ adults: 1, children: 0, rooms: 1 });
const STAY = Object.freeze({ checkIn: "2027-03-10", checkOut: "2027-03-12" });

async function publish(hotelId) {
    await getPrisma().hotel.update({
        where: { id: hotelId },
        data: { status: HOTEL_STATUSES.PUBLISHED },
    });
}

async function createHotelWithRooms(owner, { hotelName, unit, capacities }) {
    const hotel = await createDraftHotel(owner, { name: hotelName });
    const created = await createUnit(owner, hotel.id, unit);
    const rooms = [];
    for (const [index, maxGuests] of capacities.entries()) {
        const roomType = await createRoomType(owner, hotel.id, {
            name: `Tipo ${index + 1}`,
            maxGuests,
        });
        rooms.push(
            await createRoom(owner, created.id, roomType.id, {
                number: String(101 + index),
            }),
        );
    }
    return { hotel, unit: created, rooms };
}

function unitIds(result) {
    return result.items.map((item) => item.unitId);
}

describe("search against MySQL", () => {
    let owner;
    let beach;
    let mountain;
    let draft;

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createManager();
        beach = await createHotelWithRooms(owner, {
            hotelName: "Hotel Mar Azul",
            unit: {
                name: "Unidade Gonzaga",
                address: {
                    zipCode: "11060-001",
                    street: "Avenida Ana Costa",
                    neighborhood: "Gonzaga",
                    city: "Santos",
                    state: "SP",
                },
            },
            capacities: [2, 4],
        });
        mountain = await createHotelWithRooms(owner, {
            hotelName: "Pousada Serra",
            unit: {
                name: "Unidade Centro",
                address: {
                    zipCode: "12460-000",
                    street: "Rua Principal",
                    neighborhood: "Centro",
                    city: "Campos do Jordão",
                    state: "SP",
                },
            },
            capacities: [2],
        });
        draft = await createHotelWithRooms(owner, {
            hotelName: "Hotel Mar Rascunho",
            unit: { name: "Unidade Rascunho" },
            capacities: [2],
        });
        await publish(beach.hotel.id);
        await publish(mountain.hotel.id);
    });

    it("lists only units of published hotels, ordered by hotel name", async () => {
        const result = await searchService.search(DEFAULT_QUERY);

        expect(unitIds(result)).toEqual([beach.unit.id, mountain.unit.id]);
        expect(unitIds(result)).not.toContain(draft.unit.id);
        expect(result.items[0]).toMatchObject({
            hotel: { name: "Hotel Mar Azul" },
            location: { city: "Santos", state: "SP" },
            availableRoomCount: 2,
        });
    });

    it.each([
        ["hotel name", { q: "mar azul" }],
        ["unit name", { q: "gonzaga" }],
        ["city without accents or case", { city: "SANTOS" }],
        ["neighborhood", { neighborhood: "gonz" }],
    ])("filters by %s", async (name, filters) => {
        const result = await searchService.search({
            ...DEFAULT_QUERY,
            ...filters,
        });

        expect(unitIds(result)).toEqual([beach.unit.id]);
    });

    it("matches a city ignoring accents", async () => {
        const result = await searchService.search({
            ...DEFAULT_QUERY,
            city: "campos do jordao",
        });

        expect(unitIds(result)).toEqual([mountain.unit.id]);
    });

    it("filters by state", async () => {
        const result = await searchService.search({
            ...DEFAULT_QUERY,
            state: "RJ",
        });

        expect(result.total).toBe(0);
    });

    it("keeps only units that host the party", async () => {
        const result = await searchService.search({
            adults: 5,
            children: 1,
            rooms: 2,
        });

        expect(unitIds(result)).toEqual([beach.unit.id]);
    });

    it("drops a unit whose rooms are blocked in the stay", async () => {
        await getPrisma().unitBlock.create({
            data: {
                unitId: mountain.unit.id,
                startAt: calendarDateToDate("2027-03-11"),
                endAt: calendarDateToDate("2027-03-13"),
                reason: "Reforma",
                createdByUserId: owner.id,
            },
        });

        const withStay = await searchService.search({
            ...DEFAULT_QUERY,
            ...STAY,
        });
        const afterStay = await searchService.search({
            ...DEFAULT_QUERY,
            checkIn: "2027-03-13",
            checkOut: "2027-03-14",
        });

        expect(unitIds(withStay)).toEqual([beach.unit.id]);
        expect(unitIds(afterStay)).toEqual([beach.unit.id, mountain.unit.id]);
    });

    it("counts only the free rooms of the stay", async () => {
        await getPrisma().roomBlock.create({
            data: {
                roomId: beach.rooms[0].id,
                startAt: calendarDateToDate(STAY.checkIn),
                endAt: calendarDateToDate(STAY.checkOut),
                reason: "Manutenção",
                createdByUserId: owner.id,
            },
        });

        const result = await searchService.search({
            ...DEFAULT_QUERY,
            ...STAY,
            q: "Mar Azul",
        });

        expect(result.items[0].availableRoomCount).toBe(1);
    });

    describe("cache", () => {
        it("answers a repeated search from Redis", async () => {
            const first = await searchService.search(DEFAULT_QUERY);
            await publish(draft.hotel.id);

            const repeated = await searchService.search(DEFAULT_QUERY);
            await flushRedis();
            const fresh = await searchService.search(DEFAULT_QUERY);

            expect(unitIds(repeated)).toEqual(unitIds(first));
            expect(unitIds(fresh)).toContain(draft.unit.id);
        });
    });

    describe("history", () => {
        let customer;

        beforeEach(async () => {
            customer = await createUser({ role: USER_ROLES.CUSTOMER });
        });

        it("records only searches of a signed-in user", async () => {
            const anonymous = await searchService.search({
                ...DEFAULT_QUERY,
                ...STAY,
            });
            const signedIn = await searchService.search(
                { ...DEFAULT_QUERY, ...STAY, city: "Santos" },
                {},
                { user: customer },
            );

            expect(anonymous.searchId).toBeNull();
            expect(signedIn.searchId).toEqual(expect.any(String));
            const recent = await searchHistoryService.listRecent(customer);
            expect(recent.items).toEqual([
                expect.objectContaining({
                    id: signedIn.searchId,
                    destination: "Santos",
                    ...STAY,
                    guests: 1,
                }),
            ]);
        });

        it("keeps the latest searches and detaches metrics of pruned ones", async () => {
            const oldest = await searchService.search(
                { ...DEFAULT_QUERY, ...STAY },
                {},
                { user: customer },
            );
            await getPrisma().searchImpression.create({
                data: {
                    unitId: beach.unit.id,
                    userId: customer.id,
                    searchId: oldest.searchId,
                },
            });
            for (
                let adults = 2;
                adults <= MAX_RECENT_SEARCHES + 1;
                adults += 1
            ) {
                await searchService.search(
                    { ...DEFAULT_QUERY, ...STAY, adults },
                    {},
                    { user: customer },
                );
            }

            const stored = await getPrisma().searchHistory.findMany({
                where: { userId: customer.id },
                select: { id: true },
            });
            const impression = await getPrisma().searchImpression.findFirst({
                where: { userId: customer.id },
                select: { searchId: true },
            });
            expect(stored).toHaveLength(MAX_RECENT_SEARCHES);
            expect(stored.map(({ id }) => id)).not.toContain(oldest.searchId);
            expect(impression.searchId).toBeNull();
        });

        it("replaces a repeated search", async () => {
            const query = { ...DEFAULT_QUERY, ...STAY, city: "Santos" };
            await searchService.search(query, {}, { user: customer });
            const repeated = await searchService.search(
                query,
                {},
                { user: customer },
            );

            const recent = await searchHistoryService.listRecent(customer);
            expect(recent.items.map(({ id }) => id)).toEqual([
                repeated.searchId,
            ]);
        });
    });
});
