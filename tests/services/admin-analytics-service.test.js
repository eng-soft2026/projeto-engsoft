import { describe, expect, it, vi } from "vitest";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { createAdminAnalyticsService } from "../../src/services/admin-analytics-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const ADMIN = { role: USER_ROLES.ADMIN };
const PERIOD = { from: "2027-03-10", to: "2027-03-11" };
const HOTELS = [
    { id: "hotel-1", name: "Atlântico" },
    { id: "hotel-2", name: "Bosque" },
    { id: "hotel-3", name: "Centro" },
];

function buildItem(
    hotelId,
    reservationId,
    status,
    grossAmount = "100.09",
    fee = "10.00",
) {
    return {
        room: { unit: { hotelId } },
        reservationId,
        status,
        grossAmount,
        platformCommission: fee,
        serviceFee: fee,
    };
}

function createService() {
    const alerts = [
        { hotelId: "hotel-1", unitId: "unit-1", date: "2027-03-19" },
    ];
    const repository = {
        listAnalyticsHotels: vi.fn().mockResolvedValue(HOTELS),
        listAnalyticsItems: vi
            .fn()
            .mockResolvedValue([
                buildItem("hotel-1", "reservation-1", "CONFIRMED"),
                buildItem("hotel-1", "reservation-1", "COMPLETED"),
                buildItem("hotel-2", "reservation-1", "CONFIRMED"),
                buildItem(
                    "hotel-2",
                    "reservation-2",
                    "COMPLETED",
                    "100.10",
                    "10.01",
                ),
                buildItem("hotel-1", "reservation-3", "CANCELLED"),
                buildItem("hotel-1", "reservation-3", "CANCELLED"),
                buildItem("hotel-2", "reservation-4", "NO_SHOW"),
            ]),
        listUnitCapacities: vi.fn().mockResolvedValue(
            HOTELS.slice(0, 2).map((hotel, index) => ({
                id: `unit-${index + 1}`,
                hotel,
                blocks: [],
                rooms: [{ id: `room-${index + 1}`, blocks: [] }],
            })),
        ),
        listSoldNights: vi.fn().mockResolvedValue(
            ["unit-1", "unit-1", "unit-2"].map((unitId) => ({
                unitId,
                stayDate: new Date(PERIOD.from),
            })),
        ),
    };
    const dashboard = {
        users: {
            period: { from: "2027-02-16", to: "2027-03-18" },
            newCustomers: 4,
            newManagers: 1,
        },
        hotels: { underReview: 0, published: 2, blocked: 1 },
        reviewReports: { pending: 2 },
        overbooking: {
            period: { from: "2027-03-18", to: "2027-04-17" },
            alerts,
        },
    };
    const dashboardService = {
        getDashboard: vi.fn().mockResolvedValue(dashboard),
    };
    const clock = createFakeClock("2027-03-18T12:00:00.000Z");
    const service = createAdminAnalyticsService({
        adminDashboardRepository: repository,
        adminDashboardService: dashboardService,
        clock: clock.now,
    });

    return { service, repository, dashboard, dashboardService };
}

describe("adminAnalyticsService.getAnalytics", () => {
    it("aggregates reservations and money globally and per hotel", async () => {
        const { service, repository, dashboard, dashboardService } =
            createService();

        const { period, global, byHotel } = await service.getAnalytics(
            ADMIN,
            PERIOD,
        );

        expect(period).toEqual(PERIOD);
        const range = {
            checkIn: new Date(PERIOD.from),
            checkOut: new Date(PERIOD.to),
        };
        expect(repository.listAnalyticsItems).toHaveBeenCalledWith(range);
        expect(repository.listSoldNights).toHaveBeenCalledWith(range);
        expect(repository.listUnitCapacities).toHaveBeenCalledWith(range);
        expect(dashboardService.getDashboard).toHaveBeenCalledWith(
            new Date("2027-03-18T12:00:00.000Z"),
        );
        expect(global).toEqual({
            ...dashboard,
            reservations: { count: 2, cancellations: 2, noShows: 1 },
            revenue: {
                grossAmount: "400.37",
                platformCommission: "40.01",
                serviceFee: "40.01",
                netAmount: "360.36",
                averageTicket: "200.18",
            },
            occupancy: { soldNights: 3, availableNights: 2, rate: "150.00" },
            refunds: null,
        });
        expect(byHotel).toHaveLength(3);
        expect(byHotel[0]).toMatchObject({
            hotelId: "hotel-1",
            reservations: { count: 1, cancellations: 2, noShows: 0 },
            revenue: { grossAmount: "200.18", platformCommission: "20.00" },
            occupancy: { soldNights: 2, availableNights: 1, rate: "200.00" },
            overbooking: dashboard.overbooking,
            refunds: null,
        });
        expect(byHotel[1]).toMatchObject({
            hotelId: "hotel-2",
            reservations: { count: 2, cancellations: 0, noShows: 1 },
            revenue: { grossAmount: "200.19", averageTicket: "100.09" },
            overbooking: { period: dashboard.overbooking.period, alerts: [] },
            refunds: null,
        });
        expect(byHotel[2]).toMatchObject({
            hotelId: "hotel-3",
            reservations: { count: 0, cancellations: 0, noShows: 0 },
            revenue: { grossAmount: "0.00", averageTicket: "0.00" },
            occupancy: { soldNights: 0, availableNights: 0, rate: "0.00" },
            refunds: null,
        });
    });

    it("defaults to the current month", async () => {
        const { service } = createService();

        const { period } = await service.getAnalytics(ADMIN, {});

        expect(period).toEqual({ from: "2027-03-01", to: "2027-04-01" });
    });

    it.each([USER_ROLES.MANAGER, USER_ROLES.CUSTOMER])(
        "rejects %s before querying global data",
        async (role) => {
            const { service, repository, dashboardService } = createService();

            await expect(
                service.getAnalytics({ role }, PERIOD),
            ).rejects.toMatchObject({
                code: "FORBIDDEN",
            });
            expect(repository.listAnalyticsHotels).not.toHaveBeenCalled();
            expect(dashboardService.getDashboard).not.toHaveBeenCalled();
        },
    );
});
