import { cache } from "react";
import { notFound } from "next/navigation";
import { Card, CardTitle } from "../../../components/ui/card.jsx";
import { USER_ROLES } from "../../../constants/user-roles.js";
import { NotFoundError, ValidationError } from "../../../lib/errors.js";
import { getCurrentUser } from "../../../modules/auth/guards.js";
import { FavoriteButton } from "../../../modules/favorites/components/favorite-button.jsx";
import { FAVORITE_KINDS } from "../../../modules/favorites/favorite-lists.js";
import { PublicHotelGallery } from "../../../modules/hotels/components/public-hotel-gallery.jsx";
import {
    PublicRoomAmenities,
    PublicRoomDetails,
    PublicRoomHeader,
    PublicRoomNightlyPrice,
    PublicRoomPriceSummary,
    PublicRoomStayForm,
} from "../../../modules/rooms/components/public-room-sections.jsx";
import { RoomBookingPanel } from "../../../modules/rooms/components/room-booking-panel.jsx";
import {
    buildRoomMetadata,
    collectRoomAmenities,
    formatRoomTitle,
    presentPriceSummary,
    resolveBookingState,
} from "../../../modules/rooms/public-room-presenter.js";
import { parseSearchParams } from "../../../modules/search/search-query.js";
import {
    pickUnitStayParams,
    UNBOOKABLE_STAY_MESSAGE,
} from "../../../modules/units/public-unit-presenter.js";
import { roomParamsSchema } from "../../../schemas/room-schemas.js";
import { availabilityService } from "../../../services/availability-service.js";
import { pricingService } from "../../../services/pricing-service.js";
import { publicCatalogService } from "../../../services/public-catalog-service.js";

const ANY_ROOM_GUESTS = 1;

const loadPublicRoom = cache(async (roomId) => {
    const params = roomParamsSchema.safeParse({ id: roomId });
    if (!params.success) {
        return null;
    }
    try {
        return await publicCatalogService.getRoom(params.data.id);
    } catch (error) {
        if (error instanceof NotFoundError) {
            return null;
        }
        throw error;
    }
});

const EMPTY_STAY = Object.freeze({
    stay: null,
    isAvailable: false,
    priceSummary: null,
    stayError: null,
});

async function loadRoomStay(room, stayParams) {
    const { query, error } = parseSearchParams(stayParams);
    if (error) {
        return { ...EMPTY_STAY, stayError: error };
    }
    if (!query.checkIn) {
        return EMPTY_STAY;
    }
    const stay = { checkIn: query.checkIn, checkOut: query.checkOut };
    try {
        const [availability, quote] = await Promise.all([
            availabilityService.listAvailableRooms({
                unitId: room.unit.id,
                ...stay,
                guests: ANY_ROOM_GUESTS,
            }),
            pricingService.quoteStay({ roomIds: [room.id], ...stay }),
        ]);
        return {
            stay,
            isAvailable: availability.rooms.some(({ id }) => id === room.id),
            priceSummary: presentPriceSummary(quote),
            stayError: null,
        };
    } catch (stayError) {
        if (stayError instanceof ValidationError) {
            return { ...EMPTY_STAY, stayError: UNBOOKABLE_STAY_MESSAGE };
        }
        throw stayError;
    }
}

export async function generateMetadata({ params }) {
    const { id } = await params;
    const room = await loadPublicRoom(id);
    return buildRoomMetadata(room);
}

export default async function PublicRoomPage({ params, searchParams }) {
    const { id } = await params;
    const room = await loadPublicRoom(id);
    if (!room) {
        notFound();
    }
    const viewer = await getCurrentUser();
    const stayParams = pickUnitStayParams(await searchParams);
    const { stay, isAvailable, priceSummary, stayError } = await loadRoomStay(
        room,
        stayParams,
    );
    const bookingState = resolveBookingState({
        hasDates: stay !== null,
        isAvailable,
        stayError,
    });

    return (
        <div className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <PublicRoomHeader room={room} stayParams={stayParams} />
                <FavoriteButton
                    kind={FAVORITE_KINDS.ROOM}
                    targetId={room.id}
                    targetName={formatRoomTitle(room)}
                    isSignedIn={Boolean(viewer)}
                    isCustomer={viewer?.role === USER_ROLES.CUSTOMER}
                />
            </div>
            <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
                <div className="flex flex-col gap-6">
                    <PublicHotelGallery
                        hotelName={formatRoomTitle(room)}
                        images={room.roomType.images}
                        emptyLabel="Quarto sem fotos"
                    />
                    <PublicRoomDetails room={room} />
                    <PublicRoomAmenities
                        amenities={collectRoomAmenities(room)}
                    />
                </div>
                <Card
                    aria-labelledby="room-booking-title"
                    className="flex h-fit flex-col gap-4"
                >
                    <CardTitle>
                        <span id="room-booking-title">Reserve este quarto</span>
                    </CardTitle>
                    <PublicRoomNightlyPrice price={room.effectivePrice} />
                    <PublicRoomStayForm
                        roomId={room.id}
                        stayParams={stayParams}
                    />
                    {stayError && (
                        <p role="alert" className="text-danger text-sm">
                            {stayError}
                        </p>
                    )}
                    {priceSummary && (
                        <PublicRoomPriceSummary summary={priceSummary} />
                    )}
                    <RoomBookingPanel
                        roomId={room.id}
                        unitId={room.unit.id}
                        checkIn={stay?.checkIn ?? null}
                        checkOut={stay?.checkOut ?? null}
                        isBookable={bookingState.isBookable}
                        reason={stayError ? null : bookingState.reason}
                    />
                </Card>
            </div>
        </div>
    );
}
