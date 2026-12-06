const EARTH_RADIUS_KM = 6371.0088;
const KM_PER_LATITUDE_DEGREE = (Math.PI * EARTH_RADIUS_KM) / 180;

function toRadians(degrees) {
    return (degrees * Math.PI) / 180;
}

export function calculateDistanceKm(origin, destination) {
    const latitudeDelta = toRadians(destination.latitude - origin.latitude);
    const longitudeDelta = toRadians(destination.longitude - origin.longitude);
    const haversine =
        Math.sin(latitudeDelta / 2) ** 2 +
        Math.cos(toRadians(origin.latitude)) *
            Math.cos(toRadians(destination.latitude)) *
            Math.sin(longitudeDelta / 2) ** 2;
    return (
        2 *
        EARTH_RADIUS_KM *
        Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine))
    );
}

export function buildBoundingBox({ latitude, longitude }, radiusKm) {
    const latitudeDelta = radiusKm / KM_PER_LATITUDE_DEGREE;
    const farthestLatitude = Math.min(Math.abs(latitude) + latitudeDelta, 89);
    const longitudeScale = Math.cos(toRadians(farthestLatitude));
    const longitudeDelta = radiusKm / (KM_PER_LATITUDE_DEGREE * longitudeScale);
    return {
        minLatitude: latitude - latitudeDelta,
        maxLatitude: latitude + latitudeDelta,
        minLongitude: longitude - longitudeDelta,
        maxLongitude: longitude + longitudeDelta,
    };
}

export function isWithinRadius(origin, coordinates, radiusKm) {
    if (!coordinates) {
        return false;
    }
    const { latitude, longitude } = coordinates;
    if (latitude === null || latitude === undefined) {
        return false;
    }
    if (longitude === null || longitude === undefined) {
        return false;
    }
    const destination = {
        latitude: Number(latitude),
        longitude: Number(longitude),
    };
    return calculateDistanceKm(origin, destination) <= radiusKm;
}
