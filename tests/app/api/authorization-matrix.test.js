import { beforeEach, describe, expect, it, vi } from "vitest";
import * as adminAuditLogs from "../../../src/app/api/admin/audit-logs/route.js";
import * as adminAnalytics from "../../../src/app/api/admin/analytics/route.js";
import * as adminDashboard from "../../../src/app/api/admin/dashboard/route.js";
import * as adminHotelActionsApprove from "../../../src/app/api/admin/hotels/[id]/approve/route.js";
import * as adminHotelActionsBlock from "../../../src/app/api/admin/hotels/[id]/block/route.js";
import * as adminHotelActionsRequestChanges from "../../../src/app/api/admin/hotels/[id]/request-changes/route.js";
import * as adminHotelActionsUnblock from "../../../src/app/api/admin/hotels/[id]/unblock/route.js";
import * as adminHotels from "../../../src/app/api/admin/hotels/route.js";
import * as adminJobs from "../../../src/app/api/admin/jobs/route.js";
import * as adminJobRequeue from "../../../src/app/api/admin/jobs/[id]/requeue/route.js";
import * as adminReservation from "../../../src/app/api/admin/reservations/[id]/route.js";
import * as adminReviewReports from "../../../src/app/api/admin/review-reports/route.js";
import * as adminReviewReportAccept from "../../../src/app/api/admin/review-reports/[id]/accept/route.js";
import * as adminReviewReportReject from "../../../src/app/api/admin/review-reports/[id]/reject/route.js";
import * as adminUsers from "../../../src/app/api/admin/users/route.js";
import * as adminUserDeactivate from "../../../src/app/api/admin/users/[id]/deactivate/route.js";
import * as adminUserReactivate from "../../../src/app/api/admin/users/[id]/reactivate/route.js";
import * as amenities from "../../../src/app/api/amenities/route.js";
import * as hotels from "../../../src/app/api/hotels/route.js";
import * as hotel from "../../../src/app/api/hotels/[id]/route.js";
import * as hotelAcceptances from "../../../src/app/api/hotels/[id]/acceptances/route.js";
import * as hotelAmenities from "../../../src/app/api/hotels/[id]/amenities/route.js";
import * as hotelImages from "../../../src/app/api/hotels/[id]/images/route.js";
import * as hotelImage from "../../../src/app/api/hotels/[id]/images/[imageId]/route.js";
import * as hotelManagers from "../../../src/app/api/hotels/[id]/managers/route.js";
import * as hotelManager from "../../../src/app/api/hotels/[id]/managers/[userId]/route.js";
import * as hotelPolicies from "../../../src/app/api/hotels/[id]/policies/route.js";
import * as hotelRoomTypes from "../../../src/app/api/hotels/[id]/room-types/route.js";
import * as hotelSubmitReview from "../../../src/app/api/hotels/[id]/submit-review/route.js";
import * as hotelReservations from "../../../src/app/api/hotels/[id]/reservations/route.js";
import * as hotelReviews from "../../../src/app/api/hotels/[id]/reviews/route.js";
import * as hotelUnits from "../../../src/app/api/hotels/[id]/units/route.js";
import * as blocks from "../../../src/app/api/blocks/[id]/route.js";
import * as roomBlocks from "../../../src/app/api/rooms/[id]/blocks/route.js";
import * as unitBlocks from "../../../src/app/api/units/[id]/blocks/route.js";
import * as geocodingResolveAddress from "../../../src/app/api/geocoding/resolve-address/route.js";
import * as notifications from "../../../src/app/api/notifications/route.js";
import * as notificationRead from "../../../src/app/api/notifications/[id]/read/route.js";
import * as notificationsReadAll from "../../../src/app/api/notifications/read-all/route.js";
import * as managerAnalytics from "../../../src/app/api/manager/analytics/route.js";
import * as managerDashboard from "../../../src/app/api/manager/dashboard/route.js";
import * as managerPromotions from "../../../src/app/api/manager/promotions/route.js";
import * as managerPromotion from "../../../src/app/api/manager/promotions/[id]/route.js";
import * as managerPromotionActivate from "../../../src/app/api/manager/promotions/[id]/activate/route.js";
import * as managerPromotionDeactivate from "../../../src/app/api/manager/promotions/[id]/deactivate/route.js";
import * as media from "../../../src/app/api/media/[id]/route.js";
import * as mediaSignUpload from "../../../src/app/api/media/sign-upload/route.js";
import * as reservationHolds from "../../../src/app/api/reservation-holds/route.js";
import * as reservationHold from "../../../src/app/api/reservation-holds/[id]/route.js";
import * as paymentCreateIntent from "../../../src/app/api/payments/create-intent/route.js";
import * as reservations from "../../../src/app/api/reservations/route.js";
import * as reservation from "../../../src/app/api/reservations/[id]/route.js";
import * as reservationCancelRoom from "../../../src/app/api/reservations/[id]/cancel-room/route.js";
import * as reservationComplete from "../../../src/app/api/reservations/[id]/complete/route.js";
import * as reservationNoShow from "../../../src/app/api/reservations/[id]/no-show/route.js";
import * as reviewComments from "../../../src/app/api/reviews/[id]/comments/route.js";
import * as reviewMedia from "../../../src/app/api/reviews/[id]/media/route.js";
import * as reviewReplies from "../../../src/app/api/reviews/[id]/replies/route.js";
import * as favoriteHotelLists from "../../../src/app/api/favorite-hotel-lists/route.js";
import * as favoriteHotelListItems from "../../../src/app/api/favorite-hotel-lists/[id]/items/route.js";
import * as favoriteHotelListItem from "../../../src/app/api/favorite-hotel-lists/[id]/items/[itemId]/route.js";
import * as favoriteRoomLists from "../../../src/app/api/favorite-room-lists/route.js";
import * as favoriteRoomListItems from "../../../src/app/api/favorite-room-lists/[id]/items/route.js";
import * as favoriteRoomListItem from "../../../src/app/api/favorite-room-lists/[id]/items/[itemId]/route.js";
import * as reviewReport from "../../../src/app/api/reviews/[id]/report/route.js";
import * as reviews from "../../../src/app/api/reviews/route.js";
import * as searchRecent from "../../../src/app/api/search/recent/route.js";
import * as policies from "../../../src/app/api/policies/[id]/route.js";
import * as roomTypes from "../../../src/app/api/room-types/[id]/route.js";
import * as roomTypeAmenities from "../../../src/app/api/room-types/[id]/amenities/route.js";
import * as roomTypeImages from "../../../src/app/api/room-types/[id]/images/route.js";
import * as roomTypeImage from "../../../src/app/api/room-types/[id]/images/[imageId]/route.js";
import * as rooms from "../../../src/app/api/rooms/[id]/route.js";
import * as roomAmenities from "../../../src/app/api/rooms/[id]/amenities/route.js";
import * as roomPricePeriods from "../../../src/app/api/rooms/[id]/price-periods/route.js";
import * as pricePeriods from "../../../src/app/api/price-periods/[id]/route.js";
import * as units from "../../../src/app/api/units/[id]/route.js";
import * as unitAmenities from "../../../src/app/api/units/[id]/amenities/route.js";
import * as unitImages from "../../../src/app/api/units/[id]/images/route.js";
import * as unitImage from "../../../src/app/api/units/[id]/images/[imageId]/route.js";
import * as unitLocation from "../../../src/app/api/units/[id]/location/route.js";
import * as unitRooms from "../../../src/app/api/units/[id]/rooms/route.js";
import * as usersMe from "../../../src/app/api/users/me/route.js";
import * as metrics from "../../../src/app/api/metrics/route.js";
import { ROUTE_ACCESS_TABLE } from "../../architecture/route-access.table.js";
import { HOTEL_ID } from "../../helpers/http.js";

const { auth, findActiveUser, businessOperation, service } = vi.hoisted(() => {
    const businessOperation = vi.fn();
    return {
        auth: vi.fn(),
        findActiveUser: vi.fn(),
        businessOperation,
        service: new Proxy({}, { get: () => businessOperation }),
    };
});

vi.mock("../../../src/modules/auth/auth.js", () => ({ auth }));
vi.mock("../../../src/services/auth-service.js", () => ({
    authService: { findActiveUser },
}));
vi.mock("../../../src/services/acceptance-service.js", () => ({
    acceptanceService: service,
}));
vi.mock("../../../src/services/amenity-association-service.js", () => ({
    amenityAssociationService: service,
}));
vi.mock("../../../src/services/admin-audit-log-service.js", () => ({
    adminAuditLogService: service,
}));
vi.mock("../../../src/services/admin-job-service.js", () => ({
    adminJobService: service,
}));
vi.mock("../../../src/services/admin-review-report-service.js", () => ({
    adminReviewReportService: service,
}));
vi.mock("../../../src/services/admin-user-service.js", () => ({
    adminUserService: service,
}));
vi.mock("../../../src/services/amenity-service.js", () => ({
    amenityService: service,
}));
vi.mock("../../../src/services/availability-block-service.js", () => ({
    availabilityBlockService: service,
}));
vi.mock("../../../src/services/favorite-hotel-list-service.js", () => ({
    favoriteHotelListService: service,
}));
vi.mock("../../../src/services/favorite-room-list-service.js", () => ({
    favoriteRoomListService: service,
}));
vi.mock("../../../src/services/hotel-image-service.js", () => ({
    hotelImageService: service,
}));
vi.mock("../../../src/services/hotel-manager-service.js", () => ({
    hotelManagerService: service,
}));
vi.mock("../../../src/services/admin-dashboard-service.js", () => ({
    adminDashboardService: service,
}));
vi.mock("../../../src/services/hotel-service.js", () => ({
    hotelService: service,
}));
vi.mock("../../../src/modules/maps/geocoding-service.js", () => ({
    geocodingService: service,
}));
vi.mock("../../../src/modules/media/media-service.js", () => ({
    mediaService: service,
}));
vi.mock("../../../src/services/policy-service.js", () => ({
    policyService: service,
}));
vi.mock("../../../src/services/promotion-service.js", () => ({
    promotionService: service,
}));
vi.mock("../../../src/services/reservation-hold-service.js", () => ({
    reservationHoldService: service,
}));
vi.mock("../../../src/services/manager-review-service.js", () => ({
    managerReviewService: service,
}));
vi.mock("../../../src/services/review-media-service.js", () => ({
    reviewMediaService: service,
}));
vi.mock("../../../src/services/review-service.js", () => ({
    reviewService: service,
}));
vi.mock("../../../src/services/room-price-period-service.js", () => ({
    roomPricePeriodService: service,
}));
vi.mock("../../../src/services/room-service.js", () => ({
    roomService: service,
}));
vi.mock("../../../src/services/room-type-image-service.js", () => ({
    roomTypeImageService: service,
}));
vi.mock("../../../src/services/room-type-service.js", () => ({
    roomTypeService: service,
}));
vi.mock("../../../src/services/unit-image-service.js", () => ({
    unitImageService: service,
}));
vi.mock("../../../src/services/search-history-service.js", () => ({
    searchHistoryService: service,
}));
vi.mock("../../../src/services/unit-service.js", () => ({
    unitService: service,
}));
vi.mock("../../../src/services/user-service.js", () => ({
    userService: service,
}));

const ROUTE_HANDLERS = new Map([
    ["/api/admin/analytics", adminAnalytics],
    ["/api/admin/dashboard", adminDashboard],
    ["/api/admin/hotels", adminHotels],
    ["/api/admin/hotels/:id/approve", adminHotelActionsApprove],
    ["/api/admin/hotels/:id/block", adminHotelActionsBlock],
    ["/api/admin/hotels/:id/request-changes", adminHotelActionsRequestChanges],
    ["/api/admin/hotels/:id/unblock", adminHotelActionsUnblock],
    ["/api/admin/audit-logs", adminAuditLogs],
    ["/api/admin/jobs", adminJobs],
    ["/api/admin/jobs/:id/requeue", adminJobRequeue],
    ["/api/admin/reservations/:id", adminReservation],
    ["/api/admin/review-reports", adminReviewReports],
    ["/api/admin/review-reports/:id/accept", adminReviewReportAccept],
    ["/api/admin/review-reports/:id/reject", adminReviewReportReject],
    ["/api/admin/users", adminUsers],
    ["/api/admin/users/:id/deactivate", adminUserDeactivate],
    ["/api/admin/users/:id/reactivate", adminUserReactivate],
    ["/api/amenities", amenities],
    ["/api/blocks/:id", blocks],
    ["/api/hotels", hotels],
    ["/api/hotels/:id", hotel],
    ["/api/hotels/:id/acceptances", hotelAcceptances],
    ["/api/hotels/:id/amenities", hotelAmenities],
    ["/api/hotels/:id/images", hotelImages],
    ["/api/hotels/:id/images/:imageId", hotelImage],
    ["/api/hotels/:id/managers", hotelManagers],
    ["/api/hotels/:id/managers/:userId", hotelManager],
    ["/api/hotels/:id/policies", hotelPolicies],
    ["/api/hotels/:id/reservations", hotelReservations],
    ["/api/hotels/:id/reviews", hotelReviews],
    ["/api/hotels/:id/room-types", hotelRoomTypes],
    ["/api/hotels/:id/submit-review", hotelSubmitReview],
    ["/api/hotels/:id/units", hotelUnits],
    ["/api/geocoding/resolve-address", geocodingResolveAddress],
    ["/api/manager/analytics", managerAnalytics],
    ["/api/notifications", notifications],
    ["/api/notifications/:id/read", notificationRead],
    ["/api/notifications/read-all", notificationsReadAll],
    ["/api/manager/dashboard", managerDashboard],
    ["/api/manager/promotions", managerPromotions],
    ["/api/manager/promotions/:id", managerPromotion],
    ["/api/manager/promotions/:id/activate", managerPromotionActivate],
    ["/api/manager/promotions/:id/deactivate", managerPromotionDeactivate],
    ["/api/media/:id", media],
    ["/api/media/sign-upload", mediaSignUpload],
    ["/api/policies/:id", policies],
    ["/api/price-periods/:id", pricePeriods],
    ["/api/reservation-holds", reservationHolds],
    ["/api/reservation-holds/:id", reservationHold],
    ["/api/payments/create-intent", paymentCreateIntent],
    ["/api/reservations", reservations],
    ["/api/reservations/:id", reservation],
    ["/api/reservations/:id/cancel-room", reservationCancelRoom],
    ["/api/reservations/:id/complete", reservationComplete],
    ["/api/reservations/:id/no-show", reservationNoShow],
    ["/api/reviews", reviews],
    ["/api/reviews/:id/comments", reviewComments],
    ["/api/reviews/:id/media", reviewMedia],
    ["/api/reviews/:id/replies", reviewReplies],
    ["/api/reviews/:id/report", reviewReport],
    ["/api/favorite-hotel-lists", favoriteHotelLists],
    ["/api/favorite-hotel-lists/:id/items", favoriteHotelListItems],
    ["/api/favorite-hotel-lists/:id/items/:itemId", favoriteHotelListItem],
    ["/api/favorite-room-lists", favoriteRoomLists],
    ["/api/favorite-room-lists/:id/items", favoriteRoomListItems],
    ["/api/favorite-room-lists/:id/items/:itemId", favoriteRoomListItem],
    ["/api/room-types/:id", roomTypes],
    ["/api/room-types/:id/amenities", roomTypeAmenities],
    ["/api/room-types/:id/images", roomTypeImages],
    ["/api/room-types/:id/images/:imageId", roomTypeImage],
    ["/api/rooms/:id", rooms],
    ["/api/rooms/:id/amenities", roomAmenities],
    ["/api/rooms/:id/blocks", roomBlocks],
    ["/api/rooms/:id/price-periods", roomPricePeriods],
    ["/api/search/recent", searchRecent],
    ["/api/units/:id", units],
    ["/api/units/:id/amenities", unitAmenities],
    ["/api/units/:id/blocks", unitBlocks],
    ["/api/units/:id/location", unitLocation],
    ["/api/units/:id/images", unitImages],
    ["/api/units/:id/images/:imageId", unitImage],
    ["/api/units/:id/rooms", unitRooms],
    ["/api/users/me", usersMe],
    ["/api/metrics", metrics],
]);

const PROTECTED_ROUTES = ROUTE_ACCESS_TABLE.filter(
    ({ access }) => access === "authenticated" || access === "roles",
);
const USER_ROLES = ["CUSTOMER", "MANAGER", "ADMIN"];

const FORBIDDEN_SCENARIOS = PROTECTED_ROUTES.flatMap((entry) => {
    if (entry.access === "authenticated") {
        return [];
    }

    return USER_ROLES.filter((role) => !entry.roles.includes(role)).map(
        (role) => ({ entry, role }),
    );
});

function routeKey({ method, path }) {
    return `${method} ${path}`;
}

function createRequest(entry) {
    const path = entry.path
        .replace(":id", HOTEL_ID)
        .replace(":userId", "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b");
    const hasBody = ["POST", "PUT", "PATCH"].includes(entry.method);

    return new Request(`http://localhost${path}`, {
        method: entry.method,
        headers: hasBody ? { "content-type": "application/json" } : undefined,
        body: hasBody ? "{}" : undefined,
    });
}

function createRouteContext(entry) {
    const params = Object.fromEntries(
        [...entry.path.matchAll(/:([^/]+)/g)].map(([, name]) => [
            name,
            name === "userId"
                ? "7a1c9f33-8b7d-4c6a-9e21-3f1c2a4e5d0b"
                : HOTEL_ID,
        ]),
    );

    return { params: Promise.resolve(params) };
}

function getHandler(entry) {
    const handler = ROUTE_HANDLERS.get(entry.path)?.[entry.method];
    if (!handler) {
        throw new Error(`Missing HTTP handler for ${routeKey(entry)}`);
    }
    return handler;
}

async function invokeHandler(entry) {
    return getHandler(entry)(createRequest(entry), createRouteContext(entry));
}

function signInAs(role) {
    const user = { id: `user-${role.toLowerCase()}`, role, isActive: true };
    auth.mockResolvedValue({ user: { id: user.id, role: user.role } });
    findActiveUser.mockResolvedValue(user);
}

describe("HTTP authorization matrix", () => {
    beforeEach(() => {
        auth.mockReset().mockResolvedValue(null);
        findActiveUser.mockReset();
        businessOperation.mockReset();
    });

    it("maps every protected matrix entry to an HTTP handler", () => {
        expect(PROTECTED_ROUTES).toHaveLength(118);
        for (const entry of PROTECTED_ROUTES) {
            expect(getHandler(entry), routeKey(entry)).toEqual(
                expect.any(Function),
            );
        }
    });

    it.each(PROTECTED_ROUTES)(
        "returns 401 without a session for $method $path",
        async (entry) => {
            const response = await invokeHandler(entry);

            expect(response.status).toBe(401);
            expect((await response.json()).error.code).toBe("UNAUTHORIZED");
            expect(auth).toHaveBeenCalledOnce();
            expect(findActiveUser).not.toHaveBeenCalled();
            expect(businessOperation).not.toHaveBeenCalled();
        },
    );

    it.each(FORBIDDEN_SCENARIOS)(
        "returns 403 for $role on $entry.method $entry.path",
        async ({ entry, role }) => {
            signInAs(role);

            const response = await invokeHandler(entry);

            expect(response.status).toBe(403);
            expect((await response.json()).error.code).toBe("FORBIDDEN");
            expect(auth).toHaveBeenCalledOnce();
            expect(findActiveUser).toHaveBeenCalledOnce();
            expect(businessOperation).not.toHaveBeenCalled();
        },
    );
});
