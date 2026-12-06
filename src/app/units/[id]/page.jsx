import { cache } from "react";
import { notFound } from "next/navigation";
import { NotFoundError, ValidationError } from "../../../lib/errors.js";
import {
    PublicUnitAmenities,
    PublicUnitContact,
    PublicUnitHeader,
    PublicUnitLocation,
    PublicUnitRooms,
} from "../../../modules/units/components/public-unit-sections.jsx";
import {
    buildUnitMetadata,
    filterAvailableRooms,
    pickUnitStayParams,
    toMapCoordinates,
    UNBOOKABLE_STAY_MESSAGE,
} from "../../../modules/units/public-unit-presenter.js";
import { parseSearchParams } from "../../../modules/search/search-query.js";
import { unitParamsSchema } from "../../../schemas/unit-schemas.js";
import { availabilityService } from "../../../services/availability-service.js";
import { publicCatalogService } from "../../../services/public-catalog-service.js";

const ANY_ROOM_GUESTS = 1;

const loadPublicUnit = cache(async (unitId) => {
    const params = unitParamsSchema.safeParse({ id: unitId });
    if (!params.success) {
        return null;
    }
    try {
        return await publicCatalogService.getUnit(params.data.id);
    } catch (error) {
        if (error instanceof NotFoundError) {
            return null;
        }
        throw error;
    }
});

async function loadAvailableRoomIds(unitId, stayParams) {
    const { query, error } = parseSearchParams(stayParams);
    if (error) {
        return { availableRoomIds: null, stayError: error };
    }
    if (!query.checkIn) {
        return { availableRoomIds: null, stayError: null };
    }
    try {
        const availability = await availabilityService.listAvailableRooms({
            unitId,
            checkIn: query.checkIn,
            checkOut: query.checkOut,
            guests: ANY_ROOM_GUESTS,
        });
        return {
            availableRoomIds: availability.rooms.map((room) => room.id),
            stayError: null,
        };
    } catch (availabilityError) {
        if (availabilityError instanceof ValidationError) {
            return {
                availableRoomIds: null,
                stayError: UNBOOKABLE_STAY_MESSAGE,
            };
        }
        throw availabilityError;
    }
}

export async function generateMetadata({ params }) {
    const { id } = await params;
    const unit = await loadPublicUnit(id);
    return buildUnitMetadata(unit);
}

export default async function PublicUnitPage({ params, searchParams }) {
    const { id } = await params;
    const unit = await loadPublicUnit(id);
    if (!unit) {
        notFound();
    }
    const stayParams = pickUnitStayParams(await searchParams);
    const { availableRoomIds, stayError } = await loadAvailableRoomIds(
        unit.id,
        stayParams,
    );
    const rooms = filterAvailableRooms(unit.rooms, availableRoomIds);

    return (
        <div className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <PublicUnitHeader unit={unit} />
            <div className="grid gap-6 lg:grid-cols-2">
                <PublicUnitContact unit={unit} />
                <PublicUnitAmenities amenities={unit.amenities} />
            </div>
            <PublicUnitRooms
                rooms={rooms}
                stayParams={stayParams}
                hasDates={availableRoomIds !== null}
                stayError={stayError}
            />
            <PublicUnitLocation
                unitId={unit.id}
                address={unit.address}
                coordinates={toMapCoordinates(unit.address)}
            />
        </div>
    );
}
