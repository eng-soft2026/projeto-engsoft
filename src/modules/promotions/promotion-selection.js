import { Decimal } from "../../generated/prisma/internal/prismaNamespace.ts";
import {
    DISCOUNT_TYPES,
    MIN_NIGHTLY_PRICE_AFTER_DISCOUNT,
} from "../../constants/promotion.js";
import { floorToCents, toDecimalString } from "../../utils/money.js";

const ZERO = new Decimal(0);
const ONE_HUNDRED = new Decimal(100);

const NO_PROMOTION = Object.freeze({
    promotion: null,
    discountAmount: ZERO,
    nightDiscounts: Object.freeze([]),
});

function isTargetingRoom({ targets }, room) {
    return (
        targets.roomIds.includes(room.roomId) ||
        targets.unitIds.includes(room.unitId) ||
        targets.roomTypeIds.includes(room.roomTypeId) ||
        targets.hotelIds.includes(room.hotelId)
    );
}

function hasUsesLeft({ usageLimit, usageCount }) {
    if (usageLimit === null || usageLimit === undefined) {
        return true;
    }
    return usageCount < usageLimit;
}

function meetsMinimumSubtotal({ minimumSubtotalAmount }, subtotalAmount) {
    if (minimumSubtotalAmount === null || minimumSubtotalAmount === undefined) {
        return true;
    }
    return new Decimal(subtotalAmount).greaterThanOrEqualTo(
        minimumSubtotalAmount,
    );
}

function isOfferOpen({ isActive, validFrom, validUntil }, today) {
    return isActive && validFrom <= today && today <= validUntil;
}

function coversStay({ stayFrom, stayUntil, minimumNights }, stayDates) {
    if (stayDates.length === 0 || stayDates.length < minimumNights) {
        return false;
    }
    return stayFrom <= stayDates[0] && stayDates.at(-1) <= stayUntil;
}

export function isPromotionEligible(
    promotion,
    { room, stayDates, subtotalAmount, today },
) {
    return (
        isOfferOpen(promotion, today) &&
        coversStay(promotion, stayDates) &&
        meetsMinimumSubtotal(promotion, subtotalAmount) &&
        hasUsesLeft(promotion) &&
        isTargetingRoom(promotion, room)
    );
}

function calculateRawNightDiscount({ discountType, discountValue }, price) {
    if (discountType === DISCOUNT_TYPES.PERCENTAGE) {
        return floorToCents(price.times(discountValue).dividedBy(ONE_HUNDRED));
    }
    return floorToCents(discountValue);
}

export function calculateNightDiscount(promotion, nightPrice) {
    const price = new Decimal(nightPrice);
    const maxDiscount = Decimal.max(
        ZERO,
        price.minus(MIN_NIGHTLY_PRICE_AFTER_DISCOUNT),
    );
    const discount = calculateRawNightDiscount(promotion, price);
    return Decimal.max(ZERO, Decimal.min(discount, maxDiscount));
}

export function calculatePromotionDiscount(promotion, nights) {
    const nightDiscounts = nights.map((night) =>
        calculateNightDiscount(promotion, night.price),
    );
    const discountAmount = nightDiscounts.reduce(
        (total, discount) => total.plus(discount),
        ZERO,
    );
    return { discountAmount, nightDiscounts };
}

function compareCandidates(first, second) {
    const byDiscount = second.discountAmount.comparedTo(first.discountAmount);
    if (byDiscount !== 0) {
        return byDiscount;
    }
    return first.promotion.id < second.promotion.id ? -1 : 1;
}

function toPromotionSnapshot({ id, name, discountType, discountValue }) {
    return {
        id,
        name,
        discountType,
        discountValue: toDecimalString(discountValue),
    };
}

export function selectBestPromotion(promotions, context) {
    const candidates = promotions
        .filter((promotion) => isPromotionEligible(promotion, context))
        .map((promotion) => ({
            promotion,
            ...calculatePromotionDiscount(promotion, context.nights),
        }))
        .filter(({ discountAmount }) => discountAmount.greaterThan(ZERO))
        .sort(compareCandidates);
    if (candidates.length === 0) {
        return NO_PROMOTION;
    }
    const [best] = candidates;
    return {
        promotion: toPromotionSnapshot(best.promotion),
        discountAmount: best.discountAmount,
        nightDiscounts: best.nightDiscounts,
    };
}

export function createBestPromotionApplier(promotions, today) {
    if (promotions.length === 0) {
        return () => NO_PROMOTION;
    }
    return ({ room, stayDates, subtotalAmount, nights }) =>
        selectBestPromotion(promotions, {
            room,
            stayDates,
            subtotalAmount,
            nights,
            today,
        });
}
