import { cache } from "react";
import { notFound } from "next/navigation";
import { NotFoundError } from "../../../lib/errors.js";
import { PublicHotelGallery } from "../../../modules/hotels/components/public-hotel-gallery.jsx";
import {
    PublicHotelAcceptances,
    PublicHotelAmenities,
    PublicHotelDescription,
    PublicHotelHeader,
    PublicHotelPolicies,
    PublicHotelUnits,
} from "../../../modules/hotels/components/public-hotel-sections.jsx";
import {
    buildHotelMetadata,
    orderGalleryImages,
} from "../../../modules/hotels/public-hotel-presenter.js";
import { hotelParamsSchema } from "../../../schemas/hotel-schemas.js";
import { publicCatalogService } from "../../../services/public-catalog-service.js";

const loadPublicHotel = cache(async (hotelId) => {
    const params = hotelParamsSchema.safeParse({ id: hotelId });
    if (!params.success) {
        return null;
    }
    try {
        return await publicCatalogService.getHotel(params.data.id);
    } catch (error) {
        if (error instanceof NotFoundError) {
            return null;
        }
        throw error;
    }
});

export async function generateMetadata({ params }) {
    const { id } = await params;
    const hotel = await loadPublicHotel(id);
    return buildHotelMetadata(hotel);
}

export default async function PublicHotelPage({ params }) {
    const { id } = await params;
    const hotel = await loadPublicHotel(id);
    if (!hotel) {
        notFound();
    }

    return (
        <div className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <PublicHotelHeader hotel={hotel} />
            <PublicHotelGallery
                hotelName={hotel.name}
                images={orderGalleryImages(hotel.images)}
            />
            <div className="grid gap-6 lg:grid-cols-2">
                <PublicHotelDescription description={hotel.description} />
                <PublicHotelAmenities amenities={hotel.amenities} />
                <PublicHotelAcceptances acceptances={hotel.acceptances} />
                <PublicHotelPolicies policies={hotel.policies} />
            </div>
            <PublicHotelUnits units={hotel.units} />
        </div>
    );
}
