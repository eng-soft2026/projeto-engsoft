"use client";

import dynamic from "next/dynamic";
import { Spinner } from "../../../components/ui/spinner.jsx";

const UnitLocationMap = dynamic(
    () =>
        import("./unit-location-map.jsx").then(
            (module) => module.UnitLocationMap,
        ),
    {
        ssr: false,
        loading: () => (
            <div className="flex h-80 items-center justify-center">
                <Spinner />
            </div>
        ),
    },
);

export function PublicUnitMap({ unitId, coordinates }) {
    return (
        <UnitLocationMap
            unitId={unitId}
            latitude={coordinates.latitude}
            longitude={coordinates.longitude}
            isEditable={false}
        />
    );
}
