import { describe, expect, it, vi } from "vitest";
import { createAdminDashboardService } from "../../src/services/admin-dashboard-service.js";
import { createFakeClock } from "../helpers/factories/index.js";

const UNIT_ID = "unit-1";

function buildGroup(field, value, count) {
    return { [field]: value, _count: { _all: count } };
}

function buildUnit(rooms) {
    return {
        id: UNIT_ID,
        name: "Gonzaga",
        hotel: { id: "hotel-1", name: "Hotel Mar" },
        blocks: [],
        rooms,
    };
}

function soldNight(date) {
    return { unitId: UNIT_ID, stayDate: new Date(`${date}T00:00:00.000Z`) };
}

function createRepository(overrides = {}) {
    return {
        groupNewUsersByRole: vi
            .fn()
            .mockResolvedValue([
                buildGroup("role", "CUSTOMER", 4),
                buildGroup("role", "MANAGER", 2),
            ]),
        groupHotelsByStatus: vi
            .fn()
            .mockResolvedValue([
                buildGroup("status", "DRAFT", 7),
                buildGroup("status", "UNDER_REVIEW", 3),
                buildGroup("status", "PUBLISHED", 5),
            ]),
        countPendingReviewReports: vi.fn().mockResolvedValue(6),
        listSoldNights: vi.fn().mockResolvedValue([]),
        findUnitCapacities: vi.fn().mockResolvedValue([]),
        ...overrides,
    };
}

function createService(repository) {
    const clock = createFakeClock("2026-12-06T13:00:00.000Z");
    return createAdminDashboardService({
        adminDashboardRepository: repository,
        clock: clock.now,
    });
}

describe("AdminDashboardService.getDashboard", () => {
    it("counts new users, hotels by status and pending reports", async () => {
        const repository = createRepository();

        const dashboard = await createService(repository).getDashboard();

        expect(dashboard).toEqual({
            users: {
                period: { from: "2026-11-06", to: "2026-12-06" },
                newCustomers: 4,
                newManagers: 2,
            },
            hotels: { underReview: 3, published: 5, blocked: 0 },
            reviewReports: { pending: 6 },
            overbooking: {
                period: { from: "2026-12-06", to: "2027-01-05" },
                alerts: [],
            },
        });
        expect(repository.groupNewUsersByRole).toHaveBeenCalledWith(
            new Date("2026-11-06T03:00:00.000Z"),
        );
    });

    it("skips the capacity query without sold nights", async () => {
        const repository = createRepository();

        await createService(repository).getDashboard();

        expect(repository.listSoldNights).toHaveBeenCalledWith({
            checkIn: new Date("2026-12-06T00:00:00.000Z"),
            checkOut: new Date("2027-01-05T00:00:00.000Z"),
        });
        expect(repository.findUnitCapacities).not.toHaveBeenCalled();
    });

    it("returns no alert when occupation equals the physical capacity", async () => {
        const repository = createRepository({
            listSoldNights: vi
                .fn()
                .mockResolvedValue([soldNight("2026-12-10")]),
            findUnitCapacities: vi
                .fn()
                .mockResolvedValue([buildUnit([{ id: "r1", blocks: [] }])]),
        });

        const dashboard = await createService(repository).getDashboard();

        expect(dashboard.overbooking.alerts).toEqual([]);
        expect(repository.findUnitCapacities).toHaveBeenCalledWith(
            [UNIT_ID],
            expect.any(Object),
        );
    });

    it("alerts the nights above the physical capacity", async () => {
        const repository = createRepository({
            listSoldNights: vi
                .fn()
                .mockResolvedValue([
                    soldNight("2026-12-10"),
                    soldNight("2026-12-10"),
                ]),
            findUnitCapacities: vi
                .fn()
                .mockResolvedValue([buildUnit([{ id: "r1", blocks: [] }])]),
        });

        const dashboard = await createService(repository).getDashboard();

        expect(dashboard.overbooking.alerts).toEqual([
            {
                hotelId: "hotel-1",
                hotelName: "Hotel Mar",
                unitId: UNIT_ID,
                unitName: "Gonzaga",
                date: "2026-12-10",
                occupied: 2,
                physicalCapacity: 1,
            },
        ]);
    });

    it("counts a room blocked after the sale as excess", async () => {
        const blockedRoom = {
            id: "r1",
            blocks: [
                {
                    startAt: new Date("2026-12-10T00:00:00.000Z"),
                    endAt: new Date("2026-12-11T00:00:00.000Z"),
                },
            ],
        };
        const repository = createRepository({
            listSoldNights: vi
                .fn()
                .mockResolvedValue([soldNight("2026-12-10")]),
            findUnitCapacities: vi
                .fn()
                .mockResolvedValue([buildUnit([blockedRoom])]),
        });

        const dashboard = await createService(repository).getDashboard();

        expect(dashboard.overbooking.alerts).toMatchObject([
            { date: "2026-12-10", occupied: 1, physicalCapacity: 0 },
        ]);
    });
});
