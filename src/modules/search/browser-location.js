import { roundCoordinate } from "./search-filters.js";

export const BROWSER_LOCATION_ERRORS = Object.freeze({
    UNSUPPORTED: "unsupported",
    FAILED: "failed",
});

const GEOLOCATION_OPTIONS = Object.freeze({
    enableHighAccuracy: false,
    timeout: 10000,
    maximumAge: 600000,
});

function getGeolocation() {
    return typeof navigator === "undefined" ? undefined : navigator.geolocation;
}

export function requestBrowserLocation({ onStart, onSuccess, onError }) {
    const geolocation = getGeolocation();
    if (!geolocation) {
        onError(BROWSER_LOCATION_ERRORS.UNSUPPORTED);
        return;
    }
    onStart?.();
    geolocation.getCurrentPosition(
        ({ coords }) =>
            onSuccess({
                lat: String(roundCoordinate(coords.latitude)),
                lng: String(roundCoordinate(coords.longitude)),
            }),
        () => onError(BROWSER_LOCATION_ERRORS.FAILED),
        GEOLOCATION_OPTIONS,
    );
}
