import { ApiError, apiFetch } from "../../lib/api-client.js";

const CLIENT_ERROR_MIN_STATUS = 400;
const SERVER_ERROR_MIN_STATUS = 500;

function isClientError(error) {
    return (
        error instanceof ApiError &&
        error.status >= CLIENT_ERROR_MIN_STATUS &&
        error.status < SERVER_ERROR_MIN_STATUS
    );
}

async function releaseHold(holdId, fetchApi) {
    try {
        await fetchApi(`/api/reservation-holds/${holdId}`, {
            method: "DELETE",
        });
    } catch {
        return;
    }
}

export async function submitCheckout(
    { roomIds, checkIn, checkOut, guests },
    fetchApi = apiFetch,
) {
    const hold = await fetchApi("/api/reservation-holds", {
        method: "POST",
        body: { roomIds, checkIn, checkOut },
    });
    try {
        return await fetchApi("/api/reservations", {
            method: "POST",
            body: { holdId: hold.holdId, guests },
        });
    } catch (error) {
        if (isClientError(error)) {
            await releaseHold(hold.holdId, fetchApi);
        }
        throw error;
    }
}
