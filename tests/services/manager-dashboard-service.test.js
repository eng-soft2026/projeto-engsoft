import { describe, expect, it, vi } from "vitest";
import { createManagerDashboardService } from "../../src/services/manager-dashboard-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const MANAGER = { id: "manager-1", role: "MANAGER" };
const OTHER_MANAGER = { id: "manager-2", role: "MANAGER" };
const HOTEL_ID = "hotel-1";
const OTHER_HOTEL_ID = "hotel-2";
const UNIT_ID = "unit-1";
const ROOM_TYPE_ID = "room-type-1";

function buildHotel(id = HOTEL_ID, ownerUserId = MANAGER.id, managers = []) {
    return { id, ownerUserId, managers };
}

function buildStatusGroup(status, count, gross = "0", commission = "0") {
    return {
        status,
        _count: { _all: count },
        _sum: { grossAmount: gross, platformCommission: commission },
    };
}

function createRepository(overrides = {}) {
    return {
        groupRoomsByStatus: vi
            .fn()
            .mockResolvedValue([
                buildStatusGroup("CONFIRMED", 2, "600.00", "60.00"),
                buildStatusGroup("COMPLETED", 1, "400.00", "40.00"),
                buildStatusGroup("CANCELLED", 3, "900.00", "90.00"),
                buildStatusGroup("NO_SHOW", 1, "200.00", "20.00"),
                buildStatusGroup("PENDING_PAYMENT", 4, "800.00", "80.00"),
            ]),
        listAnalyticsRooms: vi.fn().mockResolvedValue([]),
        countReservations: vi.fn().mockResolvedValue(3),
        countPendingPayments: vi.fn().mockResolvedValue(2),
        countCheckIns: vi.fn().mockResolvedValue(1),
        groupTopRooms: vi
            .fn()
            .mockResolvedValue([{ roomId: "room-1", _count: { roomId: 4 } }]),
        findRoomLabels: vi.fn().mockResolvedValue([
            {
                id: "room-1",
                number: "101",
                roomType: { name: "Standard" },
                unit: { id: UNIT_ID, name: "Gonzaga" },
            },
        ]),
        listSoldNights: vi.fn().mockResolvedValue([
            {
                unitId: UNIT_ID,
                stayDate: new Date("2027-03-10T00:00:00.000Z"),
            },
        ]),
        findUnitCapacities: vi.fn().mockResolvedValue([
            {
                id: UNIT_ID,
                name: "Gonzaga",
                blocks: [],
                rooms: [{ id: "room-1", blocks: [] }],
            },
        ]),
        summarizeReviews: vi.fn().mockResolvedValue({
            _avg: { overallScore: null },
            _count: { _all: 0 },
        }),
        ...overrides,
    };
}

function createCache(hit = null) {
    return {
        read: vi
            .fn()
            .mockResolvedValue(
                hit ? { isHit: true, dashboard: hit } : { isHit: false },
            ),
        write: vi.fn().mockResolvedValue(undefined),
    };
}

function createService({
    repository = createRepository(),
    hotel = buildHotel(),
    unit = { id: UNIT_ID, hotelId: HOTEL_ID, hotel: buildHotel() },
    roomType = { id: ROOM_TYPE_ID, hotelId: HOTEL_ID, hotel: buildHotel() },
    cache = createCache(),
} = {}) {
    const clock = createFakeClock("2027-03-18T12:00:00.000Z");
    const hotelRepository = { findById: vi.fn().mockResolvedValue(hotel) };
    const unitRepository = {
        findByIdWithHotel: vi.fn().mockResolvedValue(unit),
    };
    const roomTypeRepository = {
        findByIdWithHotel: vi.fn().mockResolvedValue(roomType),
    };
    const service = createManagerDashboardService({
        managerDashboardRepository: repository,
        hotelRepository,
        unitRepository,
        roomTypeRepository,
        cache,
        clock: clock.now,
    });
    return { service, repository, hotelRepository, cache };
}

describe("managerDashboardService.getDashboard", () => {
    it("aggregates every hotel of the manager in the current month by default", async () => {
        const { service, repository, hotelRepository } = createService();

        const dashboard = await service.getDashboard(MANAGER, {});

        const scope = {
            userId: MANAGER.id,
            hotelId: undefined,
            unitId: undefined,
            roomTypeId: undefined,
        };
        const range = {
            checkIn: new Date("2027-03-01T00:00:00.000Z"),
            checkOut: new Date("2027-04-01T00:00:00.000Z"),
        };
        expect(hotelRepository.findById).not.toHaveBeenCalled();
        expect(repository.groupRoomsByStatus).toHaveBeenCalledWith(
            scope,
            range,
        );
        expect(repository.countCheckIns).toHaveBeenCalledWith(
            scope,
            new Date("2027-03-18T00:00:00.000Z"),
        );
        expect(dashboard).toEqual({
            period: { from: "2027-03-01", to: "2027-04-01" },
            filters: { hotelId: null, unitId: null, roomTypeId: null },
            reservations: {
                count: 3,
                cancellations: 3,
                noShows: 1,
                pendingPayments: 2,
                checkInsToday: 1,
            },
            revenue: {
                grossAmount: "1000.00",
                platformCommission: "100.00",
                netAmount: "900.00",
                averageTicket: "333.33",
            },
            occupancy: { soldNights: 1, availableNights: 31, rate: "3.22" },
            topRooms: [
                {
                    roomId: "room-1",
                    number: "101",
                    roomTypeName: "Standard",
                    unitId: UNIT_ID,
                    unitName: "Gonzaga",
                    reservations: 4,
                },
            ],
            reviews: { average: null, count: 0 },
            overbooking: { alerts: [] },
        });
    });

    it("reports the average of the visible reviews in the scope", async () => {
        const repository = createRepository({
            summarizeReviews: vi.fn().mockResolvedValue({
                _avg: { overallScore: 4.3333 },
                _count: { _all: 3 },
            }),
        });
        const { service } = createService({ repository });

        const dashboard = await service.getDashboard(MANAGER, {});

        expect(dashboard.reviews).toEqual({ average: 4.3, count: 3 });
    });

    it.each([
        ["hotel", { hotelId: HOTEL_ID }],
        ["unit", { unitId: UNIT_ID }],
        ["room type", { roomTypeId: ROOM_TYPE_ID }],
        [
            "combined filters",
            { hotelId: HOTEL_ID, unitId: UNIT_ID, roomTypeId: ROOM_TYPE_ID },
        ],
    ])("passes the %s filter to every query", async (_name, filters) => {
        const { service, repository } = createService();

        const dashboard = await service.getDashboard(MANAGER, {
            ...filters,
            from: "2027-03-10",
            to: "2027-03-12",
        });

        const scope = {
            userId: MANAGER.id,
            hotelId: filters.hotelId,
            unitId: filters.unitId,
            roomTypeId: filters.roomTypeId,
        };
        for (const query of [
            repository.groupRoomsByStatus,
            repository.countPendingPayments,
            repository.groupTopRooms,
            repository.listSoldNights,
            repository.findUnitCapacities,
            repository.summarizeReviews,
        ]) {
            expect(query.mock.calls[0][0]).toEqual(scope);
        }
        expect(dashboard.period).toEqual({
            from: "2027-03-10",
            to: "2027-03-12",
        });
        expect(dashboard.filters).toEqual({
            hotelId: filters.hotelId ?? null,
            unitId: filters.unitId ?? null,
            roomTypeId: filters.roomTypeId ?? null,
        });
    });

    it("accepts an additional manager of the hotel", async () => {
        const { service } = createService({
            hotel: buildHotel(HOTEL_ID, OTHER_MANAGER.id, [
                { userId: MANAGER.id },
            ]),
        });

        await expect(
            service.getDashboard(MANAGER, { hotelId: HOTEL_ID }),
        ).resolves.toMatchObject({ filters: { hotelId: HOTEL_ID } });
    });

    it.each([
        ["of another manager", buildHotel(HOTEL_ID, OTHER_MANAGER.id)],
        ["that does not exist", null],
    ])("hides a hotel %s with 404", async (_name, hotel) => {
        const { service, repository } = createService({ hotel });

        await expect(
            service.getDashboard(MANAGER, { hotelId: HOTEL_ID }),
        ).rejects.toMatchObject({ code: "HOTEL_NOT_FOUND" });
        expect(repository.groupRoomsByStatus).not.toHaveBeenCalled();
    });

    it.each([
        [
            "of another manager",
            {
                id: UNIT_ID,
                hotelId: OTHER_HOTEL_ID,
                hotel: buildHotel(OTHER_HOTEL_ID, OTHER_MANAGER.id),
            },
            {},
        ],
        ["that does not exist", null, {}],
        [
            "outside the filtered hotel",
            {
                id: UNIT_ID,
                hotelId: OTHER_HOTEL_ID,
                hotel: buildHotel(OTHER_HOTEL_ID),
            },
            { hotelId: HOTEL_ID },
        ],
    ])("hides a unit %s with 404", async (_name, unit, filters) => {
        const { service } = createService({ unit });

        await expect(
            service.getDashboard(MANAGER, { ...filters, unitId: UNIT_ID }),
        ).rejects.toMatchObject({ code: "UNIT_NOT_FOUND" });
    });

    it.each([
        [
            "of another manager",
            {
                id: ROOM_TYPE_ID,
                hotelId: OTHER_HOTEL_ID,
                hotel: buildHotel(OTHER_HOTEL_ID, OTHER_MANAGER.id),
            },
            {},
        ],
        [
            "outside the filtered hotel",
            {
                id: ROOM_TYPE_ID,
                hotelId: OTHER_HOTEL_ID,
                hotel: buildHotel(OTHER_HOTEL_ID),
            },
            { hotelId: HOTEL_ID },
        ],
    ])("hides a room type %s with 404", async (_name, roomType, filters) => {
        const { service } = createService({ roomType });

        await expect(
            service.getDashboard(MANAGER, {
                ...filters,
                roomTypeId: ROOM_TYPE_ID,
            }),
        ).rejects.toMatchObject({ code: "ROOM_TYPE_NOT_FOUND" });
    });

    it("returns zeros without reservations", async () => {
        const repository = createRepository({
            groupRoomsByStatus: vi.fn().mockResolvedValue([]),
            countReservations: vi.fn().mockResolvedValue(0),
            countPendingPayments: vi.fn().mockResolvedValue(0),
            countCheckIns: vi.fn().mockResolvedValue(0),
            groupTopRooms: vi.fn().mockResolvedValue([]),
            listSoldNights: vi.fn().mockResolvedValue([]),
            findUnitCapacities: vi.fn().mockResolvedValue([]),
        });
        const { service } = createService({ repository });

        const dashboard = await service.getDashboard(MANAGER, {});

        expect(repository.findRoomLabels).not.toHaveBeenCalled();
        expect(dashboard.revenue).toEqual({
            grossAmount: "0.00",
            platformCommission: "0.00",
            netAmount: "0.00",
            averageTicket: "0.00",
        });
        expect(dashboard.occupancy).toEqual({
            soldNights: 0,
            availableNights: 0,
            rate: "0.00",
        });
        expect(dashboard.topRooms).toEqual([]);
    });

    it("serves a cached dashboard without querying MySQL", async () => {
        const cached = { reservations: { count: 9 } };
        const cache = createCache(cached);
        const { service, repository } = createService({ cache });

        await expect(service.getDashboard(MANAGER, {})).resolves.toBe(cached);
        expect(cache.read).toHaveBeenCalledWith(MANAGER.id, {
            hotelId: undefined,
            unitId: undefined,
            roomTypeId: undefined,
            from: "2027-03-01",
            to: "2027-04-01",
            today: "2027-03-18",
        });
        expect(repository.groupRoomsByStatus).not.toHaveBeenCalled();
    });

    it("caches a computed dashboard per manager", async () => {
        const cache = createCache();
        const { service } = createService({ cache });

        const dashboard = await service.getDashboard(MANAGER, {});

        expect(cache.write).toHaveBeenCalledWith(
            MANAGER.id,
            expect.objectContaining({ from: "2027-03-01" }),
            dashboard,
        );
    });
});

describe("managerDashboardService.getAnalyticsDashboard", () => {
    it("builds the daily series when the cached dashboard has only period totals", async () => {
        const cached = {
            period: { from: "2027-03-10", to: "2027-03-12" },
            filters: { hotelId: null, unitId: null, roomTypeId: null },
        };
        const cache = createCache(cached);
        const repository = createRepository({
            listAnalyticsRooms: vi.fn().mockResolvedValue([
                {
                    status: "CONFIRMED",
                    grossAmount: "80.00",
                    platformCommission: "8.00",
                    reservationId: "reservation-1",
                    reservation: {
                        checkIn: new Date("2027-03-10T00:00:00.000Z"),
                    },
                },
            ]),
            listSoldNights: vi.fn().mockResolvedValue([]),
        });
        const { service } = createService({ repository, cache });

        const dashboard = await service.getAnalyticsDashboard(MANAGER, {
            from: "2027-03-10",
            to: "2027-03-12",
        });

        expect(dashboard.daily).toHaveLength(2);
        expect(dashboard.daily[0]).toMatchObject({
            date: "2027-03-10",
            grossAmount: "80.00",
        });
        expect(dashboard.daily[1]).toMatchObject({
            date: "2027-03-11",
            grossAmount: "0.00",
            cancellations: 0,
        });
        expect(repository.listAnalyticsRooms).toHaveBeenCalledOnce();
        expect(repository.listSoldNights).toHaveBeenCalledOnce();
        expect(repository.findUnitCapacities).toHaveBeenCalledOnce();
    });

    it("builds daily metrics with scoped filters and fills the selected range", async () => {
        const repository = createRepository({
            listAnalyticsRooms: vi.fn().mockResolvedValue([
                {
                    status: "CONFIRMED",
                    grossAmount: "101.25",
                    platformCommission: "10.13",
                    reservationId: "reservation-1",
                    reservation: {
                        checkIn: new Date("2027-03-10T00:00:00.000Z"),
                    },
                },
                {
                    status: "CONFIRMED",
                    grossAmount: "50.00",
                    platformCommission: "5.00",
                    reservationId: "reservation-1",
                    reservation: {
                        checkIn: new Date("2027-03-10T00:00:00.000Z"),
                    },
                },
                {
                    status: "CANCELLED",
                    grossAmount: "60.00",
                    platformCommission: "6.00",
                    reservationId: "reservation-2",
                    reservation: {
                        checkIn: new Date("2027-03-12T00:00:00.000Z"),
                    },
                },
                {
                    status: "CANCELLED",
                    grossAmount: "60.00",
                    platformCommission: "6.00",
                    reservationId: "reservation-2",
                    reservation: {
                        checkIn: new Date("2027-03-12T00:00:00.000Z"),
                    },
                },
                {
                    status: "NO_SHOW",
                    grossAmount: "60.00",
                    platformCommission: "6.00",
                    reservationId: "reservation-3",
                    reservation: {
                        checkIn: new Date("2027-03-12T00:00:00.000Z"),
                    },
                },
            ]),
            listSoldNights: vi.fn().mockResolvedValue([
                {
                    unitId: UNIT_ID,
                    stayDate: new Date("2027-03-10T00:00:00.000Z"),
                },
            ]),
        });
        const { service } = createService({ repository });
        const filters = {
            hotelId: HOTEL_ID,
            unitId: UNIT_ID,
            roomTypeId: ROOM_TYPE_ID,
            from: "2027-03-10",
            to: "2027-03-13",
        };

        const dashboard = await service.getAnalyticsDashboard(MANAGER, filters);

        const scope = {
            userId: MANAGER.id,
            hotelId: HOTEL_ID,
            unitId: UNIT_ID,
            roomTypeId: ROOM_TYPE_ID,
        };
        const range = {
            checkIn: new Date("2027-03-10T00:00:00.000Z"),
            checkOut: new Date("2027-03-13T00:00:00.000Z"),
        };
        expect(repository.listAnalyticsRooms).toHaveBeenCalledWith(
            scope,
            range,
        );
        expect(repository.listSoldNights).toHaveBeenLastCalledWith(
            scope,
            range,
        );
        expect(dashboard.daily).toEqual([
            expect.objectContaining({
                date: "2027-03-10",
                grossAmount: "151.25",
                platformCommission: "15.13",
                netAmount: "136.12",
                reservationCount: 1,
                averageTicket: "151.25",
                soldNights: 1,
                availableNights: 1,
                occupancyRate: "100.00",
            }),
            expect.objectContaining({
                date: "2027-03-11",
                grossAmount: "0.00",
                cancellations: 0,
                soldNights: 0,
                availableNights: 1,
            }),
            expect.objectContaining({
                date: "2027-03-12",
                grossAmount: "0.00",
                cancellations: 2,
                noShows: 1,
            }),
        ]);
    });

    it("returns an empty daily series when the selected period has no records", async () => {
        const repository = createRepository({
            listAnalyticsRooms: vi.fn().mockResolvedValue([]),
            listSoldNights: vi.fn().mockResolvedValue([]),
        });
        const { service } = createService({ repository });

        const dashboard = await service.getAnalyticsDashboard(MANAGER, {
            from: "2027-03-10",
            to: "2027-03-13",
        });

        expect(dashboard.daily).toEqual([]);
    });
});
