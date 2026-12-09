import { HOTEL_STATUSES } from "../constants/hotel-statuses.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { USER_ROLES } from "../constants/user-roles.js";
import {
    listOverbookingAlerts,
    resolveAdminDashboardWindows,
} from "../modules/dashboard/admin-dashboard-rules.js";
import { adminDashboardRepository as defaultAdminDashboardRepository } from "../repositories/admin-dashboard-repository.js";
import {
    calendarDateToDate,
    getCalendarDateInTimeZone,
    zonedDateTimeToDate,
} from "../utils/calendar-date.js";

const START_OF_DAY = "00:00";

function countGroup(groups, field, value) {
    return groups.find((group) => group[field] === value)?._count._all ?? 0;
}

export function createAdminDashboardService({
    adminDashboardRepository = defaultAdminDashboardRepository,
    clock = () => new Date(),
} = {}) {
    async function loadOverbookingAlerts(window) {
        const range = {
            checkIn: calendarDateToDate(window.from),
            checkOut: calendarDateToDate(window.to),
        };
        const soldNights = await adminDashboardRepository.listSoldNights(range);
        if (soldNights.length === 0) {
            return [];
        }
        const unitIds = [...new Set(soldNights.map((night) => night.unitId))];
        const units = await adminDashboardRepository.findUnitCapacities(
            unitIds,
            range,
        );
        return listOverbookingAlerts({ units, soldNights, range });
    }

    async function getDashboard(now = clock()) {
        const today = getCalendarDateInTimeZone(now, BUSINESS_TIME_ZONE);
        const windows = resolveAdminDashboardWindows(today);
        const since = zonedDateTimeToDate(
            windows.newUsers.from,
            START_OF_DAY,
            BUSINESS_TIME_ZONE,
        );
        const [userGroups, hotelGroups, pendingReports, alerts] =
            await Promise.all([
                adminDashboardRepository.groupNewUsersByRole(since),
                adminDashboardRepository.groupHotelsByStatus(),
                adminDashboardRepository.countPendingReviewReports(),
                loadOverbookingAlerts(windows.overbooking),
            ]);
        return {
            users: {
                period: windows.newUsers,
                newCustomers: countGroup(
                    userGroups,
                    "role",
                    USER_ROLES.CUSTOMER,
                ),
                newManagers: countGroup(userGroups, "role", USER_ROLES.MANAGER),
            },
            hotels: {
                underReview: countGroup(
                    hotelGroups,
                    "status",
                    HOTEL_STATUSES.UNDER_REVIEW,
                ),
                published: countGroup(
                    hotelGroups,
                    "status",
                    HOTEL_STATUSES.PUBLISHED,
                ),
                blocked: countGroup(
                    hotelGroups,
                    "status",
                    HOTEL_STATUSES.BLOCKED,
                ),
            },
            reviewReports: { pending: pendingReports },
            overbooking: { period: windows.overbooking, alerts },
        };
    }

    return Object.freeze({ getDashboard });
}

export const adminDashboardService = createAdminDashboardService();
