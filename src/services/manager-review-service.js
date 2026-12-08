import { ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { canManageHotel } from "../modules/hotels/hotel-access.js";
import { hotelRepository as defaultHotelRepository } from "../repositories/hotel-repository.js";
import { reviewRepository as defaultReviewRepository } from "../repositories/review-repository.js";
import { presentPublicReview } from "./public-review-service.js";

function createHotelNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.HOTEL_NOT_FOUND,
        "Hotel não encontrado.",
    );
}

function presentManagerReport(reports) {
    const [report] = reports;
    if (!report) {
        return null;
    }
    return {
        status: report.status,
        reason: report.reason,
        createdAt: report.createdAt.toISOString(),
    };
}

export function presentManagerReview(review) {
    const publicReview = presentPublicReview(review);
    delete publicReview.isOwn;
    return {
        ...publicReview,
        isHidden: review.isHidden,
        myReport: presentManagerReport(review.reports),
    };
}

export function createManagerReviewService({
    hotelRepository = defaultHotelRepository,
    reviewRepository = defaultReviewRepository,
} = {}) {
    async function listHotelReviews(manager, hotelId, { page, pageSize }) {
        const hotel = await hotelRepository.findById(hotelId);
        if (!hotel || !canManageHotel(manager, hotel)) {
            throw createHotelNotFoundError();
        }
        const [reviews, total] = await Promise.all([
            reviewRepository.listByHotelForManager(
                hotel.id,
                manager.id,
                getSkipTake({ page, pageSize }),
            ),
            reviewRepository.countByHotel(hotel.id),
        ]);
        return {
            items: reviews.map(presentManagerReview),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    return Object.freeze({ listHotelReviews });
}

export const managerReviewService = createManagerReviewService();
