import { NotFoundError, ValidationError } from "../../../lib/errors.js";
import {
    presentCheckout,
    presentCheckoutError,
    selectCartRooms,
    UNAVAILABLE_UNIT_MESSAGE,
} from "../../../modules/checkout/checkout-presenter.js";
import {
    buildCheckoutHref,
    parseCheckoutQuery,
} from "../../../modules/checkout/checkout-query.js";
import { CheckoutView } from "../../../modules/checkout/components/checkout-view.jsx";
import { HOTEL_PAGE_TITLE_SUFFIX } from "../../../modules/hotels/public-hotel-presenter.js";
import { UNBOOKABLE_STAY_MESSAGE } from "../../../modules/units/public-unit-presenter.js";
import { availabilityService } from "../../../services/availability-service.js";
import { pricingService } from "../../../services/pricing-service.js";
import { publicCatalogService } from "../../../services/public-catalog-service.js";

const ANY_ROOM_GUESTS = 1;

export const metadata = {
    title: `Checkout | ${HOTEL_PAGE_TITLE_SUFFIX}`,
};

async function quoteBookableRooms(bookableRooms, stay) {
    if (bookableRooms.length === 0) {
        return null;
    }
    return pricingService.quoteStay({
        roomIds: bookableRooms.map((room) => room.id),
        checkIn: stay.checkIn,
        checkOut: stay.checkOut,
    });
}

async function loadCheckout(query) {
    const stay = { checkIn: query.checkIn, checkOut: query.checkOut };
    try {
        const [unit, availability] = await Promise.all([
            publicCatalogService.getUnit(query.unitId),
            availabilityService.listAvailableRooms({
                unitId: query.unitId,
                ...stay,
                guests: ANY_ROOM_GUESTS,
            }),
        ]);
        const { cartRooms, bookableRooms } = selectCartRooms(query.roomIds, {
            availableRooms: availability.rooms,
            unitRooms: unit.rooms,
        });
        const quote = await quoteBookableRooms(bookableRooms, stay);
        return presentCheckout({
            stay,
            unit,
            cartRooms,
            bookableRooms,
            quote,
        });
    } catch (error) {
        if (error instanceof NotFoundError) {
            return presentCheckoutError(UNAVAILABLE_UNIT_MESSAGE);
        }
        if (error instanceof ValidationError) {
            return presentCheckoutError(UNBOOKABLE_STAY_MESSAGE);
        }
        throw error;
    }
}

export default async function CheckoutPage({ searchParams }) {
    const query = parseCheckoutQuery(await searchParams);
    const checkout = query ? await loadCheckout(query) : null;

    return (
        <section className="max-w-page px-gutter py-section mx-auto flex w-full flex-col gap-6">
            <h1 className="text-foreground text-2xl font-semibold">Checkout</h1>
            <CheckoutView
                currentHref={query ? buildCheckoutHref(query) : null}
                checkout={checkout}
            />
        </section>
    );
}
