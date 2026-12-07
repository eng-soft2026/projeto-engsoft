import { cache } from "react";
import { notFound } from "next/navigation";
import { getMediaLimits } from "../../../config/media.js";
import { USER_ROLES } from "../../../constants/user-roles.js";
import { NotFoundError } from "../../../lib/errors.js";
import { getCurrentUser } from "../../../modules/auth/guards.js";
import { FavoriteButton } from "../../../modules/favorites/components/favorite-button.jsx";
import { FAVORITE_KINDS } from "../../../modules/favorites/favorite-lists.js";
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
import { HotelReviewList } from "../../../modules/reviews/components/hotel-review-list.jsx";
import {
    HOTEL_REVIEWS_PAGE_SIZE,
    buildReviewsPageHref,
    readReviewsPage,
} from "../../../modules/reviews/review-labels.js";
import { hotelParamsSchema } from "../../../schemas/hotel-schemas.js";
import { publicCatalogService } from "../../../services/public-catalog-service.js";
import { publicReviewService } from "../../../services/public-review-service.js";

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

export default async function PublicHotelPage({ params, searchParams }) {
    const { id } = await params;
    const hotel = await loadPublicHotel(id);
    if (!hotel) {
        notFound();
    }
    const viewer = await getCurrentUser();
    const reviews = await publicReviewService.listHotelReviews(
        hotel.id,
        {
            page: readReviewsPage(await searchParams),
            pageSize: HOTEL_REVIEWS_PAGE_SIZE,
        },
        viewer,
    );

    return (
        <div className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <PublicHotelHeader hotel={hotel} />
                <FavoriteButton
                    kind={FAVORITE_KINDS.HOTEL}
                    targetId={hotel.id}
                    targetName={hotel.name}
                    isSignedIn={Boolean(viewer)}
                    isCustomer={viewer?.role === USER_ROLES.CUSTOMER}
                />
            </div>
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
            <HotelReviewList
                reviews={reviews}
                mediaLimits={getMediaLimits()}
                buildPageHref={(page) => buildReviewsPageHref(hotel.id, page)}
            />
        </div>
    );
}
