import { buildManagedHotelHref } from "../hotels/managed-hotel-routes.js";

export const AVAILABILITY_CALENDAR_SEGMENT = "availability";

export function buildAvailabilityCalendarHref(
    hotelId,
    { unitId, roomId, month } = {},
) {
    const params = new URLSearchParams();
    for (const [key, value] of [
        ["unit", unitId],
        ["room", roomId],
        ["month", month],
    ]) {
        if (value) {
            params.set(key, value);
        }
    }
    const query = params.toString();
    const href = buildManagedHotelHref(hotelId, AVAILABILITY_CALENDAR_SEGMENT);
    return query ? `${href}?${query}` : href;
}
