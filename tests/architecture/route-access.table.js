export const ROUTE_ACCESS_TABLE = Object.freeze(
    [
        {
            path: "/api/notifications",
            method: "GET",
            access: "authenticated",
            resourceAccess:
                "Only notifications addressed to the authenticated user.",
        },
        {
            path: "/api/notifications/:id/read",
            method: "POST",
            access: "authenticated",
            resourceAccess:
                "Only notifications addressed to the authenticated user.",
        },
        {
            path: "/api/notifications/read-all",
            method: "POST",
            access: "authenticated",
            resourceAccess:
                "Only notifications addressed to the authenticated user.",
        },
        {
            path: "/api/admin/analytics",
            method: "GET",
            access: "roles",
            roles: ["ADMIN"],
        },
        {
            path: "/api/admin/audit-logs",
            method: "GET",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess: "Read-only global audit log query.",
        },
        {
            path: "/api/admin/dashboard",
            method: "GET",
            access: "roles",
            roles: ["ADMIN"],
        },
        {
            path: "/api/admin/hotels",
            method: "GET",
            access: "roles",
            roles: ["ADMIN"],
        },
        {
            path: "/api/admin/hotels/:id/approve",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess:
                "Global admin action; hotel status rules still apply.",
        },
        {
            path: "/api/admin/hotels/:id/block",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess:
                "Global admin action; hotel status rules still apply.",
        },
        {
            path: "/api/admin/hotels/:id/request-changes",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess:
                "Global admin action; hotel status rules still apply.",
        },
        {
            path: "/api/admin/hotels/:id/unblock",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess:
                "Global admin action; hotel status rules still apply.",
        },
        {
            path: "/api/admin/jobs",
            method: "GET",
            access: "roles",
            roles: ["ADMIN"],
        },
        {
            path: "/api/admin/jobs/:id/requeue",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess: "Global admin action on any dead-lettered job.",
        },
        {
            path: "/api/admin/review-reports",
            method: "GET",
            access: "roles",
            roles: ["ADMIN"],
        },
        {
            path: "/api/admin/review-reports/:id/accept",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess: "Global admin action on any review report.",
        },
        {
            path: "/api/admin/review-reports/:id/reject",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess: "Global admin action on any review report.",
        },
        {
            path: "/api/admin/users",
            method: "GET",
            access: "roles",
            roles: ["ADMIN"],
        },
        {
            path: "/api/admin/users/:id/deactivate",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess:
                "Global admin action; the admin cannot deactivate itself.",
        },
        {
            path: "/api/admin/users/:id/reactivate",
            method: "POST",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess: "Global admin action.",
        },
        {
            path: "/api/admin/reservations/:id",
            method: "PATCH",
            access: "roles",
            roles: ["ADMIN"],
            resourceAccess: "Global admin action on any reservation.",
        },
        {
            path: "/api/amenities",
            method: "GET",
            access: "roles",
            roles: ["MANAGER"],
        },
        {
            path: "/api/amenities",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "A manager creates amenities within their own scope.",
        },
        {
            path: "/api/auth/forgot-password",
            method: "POST",
            access: "public",
            resourceAccess:
                "Always answers the same body, so it never reveals whether the e-mail has an account.",
        },
        {
            path: "/api/auth/login",
            method: "POST",
            access: "public",
        },
        {
            path: "/api/auth/logout",
            method: "POST",
            access: "public",
            resourceAccess:
                "No application role guard; delegates to Auth.js signOut.",
        },
        {
            path: "/api/auth/register",
            method: "POST",
            access: "public",
        },
        {
            path: "/api/auth/reset-password",
            method: "POST",
            access: "public",
            resourceAccess:
                "The single-use reset token identifies the account; no session needed.",
        },
        {
            path: "/api/auth/[...nextauth]",
            method: "GET",
            access: "authjs",
        },
        {
            path: "/api/auth/[...nextauth]",
            method: "POST",
            access: "authjs",
        },
        {
            path: "/api/availability",
            method: "GET",
            access: "public",
            resourceAccess:
                "Only an active unit of a published hotel; anything else answers 404.",
        },
        {
            path: "/api/favorite-hotel-lists",
            method: "GET",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess: "Only the signed-in customer's own lists.",
        },
        {
            path: "/api/favorite-hotel-lists",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess: "Creates a list owned by the signed-in customer.",
        },
        {
            path: "/api/favorite-hotel-lists/:id/items",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer's own list; others get 404 FAVORITE_LIST_NOT_FOUND.",
        },
        {
            path: "/api/favorite-hotel-lists/:id/items/:itemId",
            method: "DELETE",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer's own list; others get 404 FAVORITE_LIST_NOT_FOUND.",
        },
        {
            path: "/api/favorite-room-lists",
            method: "GET",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess: "Only the signed-in customer's own lists.",
        },
        {
            path: "/api/favorite-room-lists",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess: "Creates a list owned by the signed-in customer.",
        },
        {
            path: "/api/favorite-room-lists/:id/items",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer's own list; others get 404 FAVORITE_LIST_NOT_FOUND.",
        },
        {
            path: "/api/favorite-room-lists/:id/items/:itemId",
            method: "DELETE",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer's own list; others get 404 FAVORITE_LIST_NOT_FOUND.",
        },
        {
            path: "/api/health",
            method: "GET",
            access: "public",
        },
        {
            path: "/api/health/ready",
            method: "GET",
            access: "public",
        },
        {
            path: "/api/home",
            method: "GET",
            access: "public",
            resourceAccess:
                "Only completed stays in active units of published, active hotels count toward destinations.",
        },
        {
            path: "/api/hotels",
            method: "GET",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Lists hotels managed by the authenticated manager.",
        },
        {
            path: "/api/hotels",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
        },
        {
            path: "/api/hotels/:id",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess:
                "MANAGER: own or co-managed hotel; ADMIN: global read.",
        },
        {
            path: "/api/hotels/:id",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may update an editable hotel.",
        },
        {
            path: "/api/hotels/:id/acceptances",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: managed hotel; ADMIN: global read.",
        },
        {
            path: "/api/hotels/:id/acceptances",
            method: "PUT",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may replace acceptances.",
        },
        {
            path: "/api/hotels/:id/amenities",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: managed hotel; ADMIN: global read.",
        },
        {
            path: "/api/hotels/:id/amenities",
            method: "PUT",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may replace amenities.",
        },
        {
            path: "/api/hotels/:id/images",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: managed hotel; ADMIN: global read.",
        },
        {
            path: "/api/hotels/:id/images",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT, may add a hotel photo.",
        },
        {
            path: "/api/hotels/:id/images/:imageId",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT, may reorder a photo or set the cover.",
        },
        {
            path: "/api/hotels/:id/images/:imageId",
            method: "DELETE",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT, may remove a hotel photo.",
        },
        {
            path: "/api/hotels/:id/managers",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only the hotel owner may change its manager list.",
        },
        {
            path: "/api/hotels/:id/managers/:userId",
            method: "DELETE",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only the hotel owner may change its manager list.",
        },
        {
            path: "/api/hotels/:id/policies",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: managed hotel; ADMIN: global read.",
        },
        {
            path: "/api/hotels/:id/policies",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may create a policy.",
        },
        {
            path: "/api/hotels/:id/room-types",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: managed hotel; ADMIN: global read.",
        },
        {
            path: "/api/hotels/:id/room-types",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may create a room type.",
        },
        {
            path: "/api/hotels/:id/submit-review",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may submit the hotel.",
        },
        {
            path: "/api/hotels/:id/reservations",
            method: "GET",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only the hotel owner or an additional manager; others get 404.",
        },
        {
            path: "/api/hotels/:id/reviews",
            method: "GET",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only the hotel owner or an additional manager; others get 404. Lists hidden reviews too, with the caller's own report.",
        },
        {
            path: "/api/hotels/:id/units",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: managed hotel; ADMIN: global read.",
        },
        {
            path: "/api/hotels/:id/units",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may create a unit.",
        },
        {
            path: "/api/blocks/:id",
            method: "DELETE",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Owner or additional manager of the block's hotel, DRAFT or PUBLISHED; others get 404.",
        },
        {
            path: "/api/geocoding/resolve-address",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Any manager may resolve a Brazilian address, rate limited per user.",
        },
        {
            path: "/api/manager/dashboard",
            method: "GET",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only hotels the manager owns or co-manages; filters on other hotels get 404.",
        },
        {
            path: "/api/manager/promotions",
            method: "GET",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only promotions of hotels the manager owns or co-manages; filter on another hotel gets 404.",
        },
        {
            path: "/api/manager/promotions",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Every target must belong to one hotel the manager owns or co-manages; others get 404.",
        },
        {
            path: "/api/manager/promotions/:id",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only promotions of hotels the manager owns or co-manages; others get 404.",
        },
        {
            path: "/api/manager/promotions/:id/activate",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only promotions of hotels the manager owns or co-manages; others get 404.",
        },
        {
            path: "/api/manager/promotions/:id/deactivate",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only promotions of hotels the manager owns or co-manages; others get 404.",
        },
        {
            path: "/api/manager/analytics",
            method: "GET",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only hotels the manager owns or co-manages; filters on other hotels get 404.",
        },
        {
            path: "/api/media/:id",
            method: "DELETE",
            access: "roles",
            roles: ["CUSTOMER", "MANAGER"],
            resourceAccess:
                "Gallery scopes: only an authorized manager of the target's hotel; REVIEW scope: only the customer who wrote the review. Wrong role for the scope gets 403.",
        },
        {
            path: "/api/media/sign-upload",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER", "MANAGER"],
            resourceAccess:
                "Gallery scopes: only an authorized manager of the target's hotel, in DRAFT; REVIEW scope: only the customer who wrote the review. Wrong role for the scope gets 403.",
        },
        {
            path: "/api/policies/:id",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: policy's hotel; ADMIN: global read.",
        },
        {
            path: "/api/policies/:id",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may update the policy.",
        },
        {
            path: "/api/price-periods/:id",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may update a price period that has not started.",
        },
        {
            path: "/api/price-periods/:id",
            method: "DELETE",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may delete a price period that has not started.",
        },
        {
            path: "/api/public/hotels/:id",
            method: "GET",
            access: "public",
            resourceAccess:
                "Only a published, active hotel; anything else answers 404.",
        },
        {
            path: "/api/public/hotels/:id/reviews",
            method: "GET",
            access: "public",
            resourceAccess:
                "Only visible reviews of a published, active hotel; anything else answers 404. The session only marks the viewer's own reviews.",
        },
        {
            path: "/api/public/rooms/:id",
            method: "GET",
            access: "public",
            resourceAccess:
                "Only an active, available room of an active type and unit of a published hotel; anything else answers 404.",
        },
        {
            path: "/api/public/units/:id",
            method: "GET",
            access: "public",
            resourceAccess:
                "Only an active unit of a published hotel; anything else answers 404.",
        },
        {
            path: "/api/search",
            method: "GET",
            access: "public",
            resourceAccess:
                "Only active units of published, active hotels with public rooms.",
        },
        {
            path: "/api/search/clicks",
            method: "POST",
            access: "public",
            resourceAccess:
                "Rate limited per IP; only a public unit; searchId kept only when it belongs to the signed-in user.",
        },
        {
            path: "/api/search/impressions",
            method: "POST",
            access: "public",
            resourceAccess:
                "Rate limited per IP; non-public units are skipped; searchId kept only when it belongs to the signed-in user.",
        },
        {
            path: "/api/search/recent",
            method: "GET",
            access: "authenticated",
            resourceAccess: "Only the signed-in user's own searches.",
        },
        {
            path: "/api/payments/create-intent",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer who owns the reservation may pay it; others get 404.",
        },
        {
            path: "/api/payments/webhook",
            method: "POST",
            access: "public",
            resourceAccess:
                "Only requests signed by Stripe (webhook secret); others get 400.",
        },
        {
            path: "/api/reservation-holds",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Any customer may hold public rooms; the hold belongs to its creator.",
        },
        {
            path: "/api/reservation-holds/:id",
            method: "DELETE",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer who created the hold may release it; others get 404.",
        },
        {
            path: "/api/reservations",
            method: "GET",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess: "Lists only the customer's own reservations.",
        },
        {
            path: "/api/reservations",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer who owns the hold may turn it into a reservation; others get 409 HOLD_EXPIRED.",
        },
        {
            path: "/api/reviews",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer who owns the reservation may review its completed room; others get 404 RESERVATION_ROOM_NOT_FOUND.",
        },
        {
            path: "/api/reviews/:id/media",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer who wrote the review may attach media; others get 404 REVIEW_NOT_FOUND.",
        },
        {
            path: "/api/reviews/:id/comments",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess:
                "Only the customer who wrote the review may comment on it; others get 404 REVIEW_NOT_FOUND.",
        },
        {
            path: "/api/reviews/:id/replies",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only the owner or an additional manager of the reviewed hotel may reply; others get 404 REVIEW_NOT_FOUND.",
        },
        {
            path: "/api/reviews/:id/report",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only the owner or an additional manager of the reviewed hotel may report it, once per manager; others get 404 REVIEW_NOT_FOUND.",
        },
        {
            path: "/api/reservations/:id",
            method: "GET",
            access: "roles",
            roles: ["CUSTOMER", "MANAGER", "ADMIN"],
            resourceAccess:
                "The customer who booked it, a manager of its hotel or ADMIN; others get 404.",
        },
        {
            path: "/api/reservations/:id",
            method: "PATCH",
            access: "roles",
            roles: ["CUSTOMER"],
            resourceAccess: "Only the customer who booked it; others get 404.",
        },
        {
            path: "/api/reservations/:id/cancel-room",
            method: "POST",
            access: "roles",
            roles: ["CUSTOMER", "MANAGER"],
            resourceAccess:
                "The customer who booked it or a manager of its hotel; others get 404.",
        },
        {
            path: "/api/reservations/:id/complete",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "A manager of its hotel; others get 404.",
        },
        {
            path: "/api/reservations/:id/no-show",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "A manager of its hotel; others get 404.",
        },
        {
            path: "/api/room-types/:id",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: type's hotel; ADMIN: global read.",
        },
        {
            path: "/api/room-types/:id",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may update the room type.",
        },
        {
            path: "/api/room-types/:id",
            method: "DELETE",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may delete the room type.",
        },
        {
            path: "/api/room-types/:id/amenities",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: type's hotel; ADMIN: global read.",
        },
        {
            path: "/api/room-types/:id/amenities",
            method: "PUT",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may replace amenities.",
        },
        {
            path: "/api/room-types/:id/images",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: type's hotel; ADMIN: global read.",
        },
        {
            path: "/api/room-types/:id/images",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT and on an active type, may add a room type photo.",
        },
        {
            path: "/api/room-types/:id/images/:imageId",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT and on an active type, may reorder a room type photo.",
        },
        {
            path: "/api/room-types/:id/images/:imageId",
            method: "DELETE",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT and on an active type, may remove a room type photo.",
        },
        {
            path: "/api/rooms/:id/blocks",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: room's hotel; ADMIN: global read.",
        },
        {
            path: "/api/rooms/:id/blocks",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Owner or additional manager of the room's hotel, DRAFT or PUBLISHED.",
        },
        {
            path: "/api/rooms/:id",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: room's hotel; ADMIN: global read.",
        },
        {
            path: "/api/rooms/:id",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may update the room.",
        },
        {
            path: "/api/rooms/:id",
            method: "DELETE",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may delete the room.",
        },
        {
            path: "/api/rooms/:id/amenities",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: room's hotel; ADMIN: global read.",
        },
        {
            path: "/api/rooms/:id/amenities",
            method: "PUT",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may replace amenities.",
        },
        {
            path: "/api/rooms/:id/price-periods",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: room's hotel; ADMIN: global read.",
        },
        {
            path: "/api/rooms/:id/price-periods",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may add a price period to an active room.",
        },
        {
            path: "/api/units/:id/blocks",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: unit's hotel; ADMIN: global read.",
        },
        {
            path: "/api/units/:id/blocks",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Owner or additional manager of the unit's hotel, DRAFT or PUBLISHED.",
        },
        {
            path: "/api/units/:id",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: unit's hotel; ADMIN: global read.",
        },
        {
            path: "/api/units/:id",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may update the unit.",
        },
        {
            path: "/api/units/:id/amenities",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: unit's hotel; ADMIN: global read.",
        },
        {
            path: "/api/units/:id/amenities",
            method: "PUT",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may replace amenities.",
        },
        {
            path: "/api/units/:id/location",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager may correct the unit marker while the hotel is a draft.",
        },
        {
            path: "/api/units/:id/images",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: managed unit hotel; ADMIN: global read.",
        },
        {
            path: "/api/units/:id/images",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT, may add a unit photo.",
        },
        {
            path: "/api/units/:id/images/:imageId",
            method: "PATCH",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT, may reorder a unit photo or set the cover.",
        },
        {
            path: "/api/units/:id/images/:imageId",
            method: "DELETE",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess:
                "Only an authorized manager, in DRAFT, may remove a unit photo.",
        },
        {
            path: "/api/units/:id/rooms",
            method: "GET",
            access: "roles",
            roles: ["MANAGER", "ADMIN"],
            resourceAccess: "MANAGER: unit's hotel; ADMIN: global read.",
        },
        {
            path: "/api/units/:id/rooms",
            method: "POST",
            access: "roles",
            roles: ["MANAGER"],
            resourceAccess: "Only an authorized manager may create a room.",
        },
        {
            path: "/api/users/me",
            method: "GET",
            access: "authenticated",
        },
        {
            path: "/api/users/me",
            method: "PATCH",
            access: "authenticated",
        },
        {
            path: "/api/metrics",
            method: "GET",
            access: "roles",
            roles: ["ADMIN"],
        },
    ].map((entry) =>
        Object.freeze({
            ...entry,
            ...(entry.roles ? { roles: Object.freeze(entry.roles) } : {}),
        }),
    ),
);
