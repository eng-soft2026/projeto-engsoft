function toCoordinate(value) {
    if (value === null || value === undefined || value === "") {
        return null;
    }
    const coordinate = Number(value);
    return Number.isFinite(coordinate) ? coordinate : null;
}

export function buildMapPoints(results) {
    return results.flatMap((result) => {
        const latitude = toCoordinate(result.location?.latitude);
        const longitude = toCoordinate(result.location?.longitude);
        if (latitude === null || longitude === null) {
            return [];
        }
        return [{ result, position: [latitude, longitude] }];
    });
}

export function buildMapBounds(points) {
    if (points.length === 0) {
        return null;
    }
    const latitudes = points.map(({ position }) => position[0]);
    const longitudes = points.map(({ position }) => position[1]);
    return [
        [Math.min(...latitudes), Math.min(...longitudes)],
        [Math.max(...latitudes), Math.max(...longitudes)],
    ];
}

export function formatMissingLocationCount(count) {
    if (count === 1) {
        return "1 hospedagem desta página não tem localização e aparece só na lista.";
    }
    return `${count} hospedagens desta página não têm localização e aparecem só na lista.`;
}
