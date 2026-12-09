import {
    DISCOUNT_TYPES,
    MAX_PERCENTAGE_DISCOUNT,
    MIN_FIXED_DISCOUNT,
    MIN_PERCENTAGE_DISCOUNT,
    PROMOTION_STATUSES,
} from "../../constants/promotion.js";
import { ValidationError } from "../../lib/errors.js";
import { compareAmounts } from "../../utils/money.js";

function isDiscountAllowed({ discountType, discountValue }) {
    if (discountType === DISCOUNT_TYPES.PERCENTAGE) {
        return (
            compareAmounts(discountValue, MIN_PERCENTAGE_DISCOUNT) >= 0 &&
            compareAmounts(discountValue, MAX_PERCENTAGE_DISCOUNT) <= 0
        );
    }
    return compareAmounts(discountValue, MIN_FIXED_DISCOUNT) >= 0;
}

export function assertValidPromotionTerms(terms) {
    if (!isDiscountAllowed(terms)) {
        throw new ValidationError(
            terms.discountType === DISCOUNT_TYPES.PERCENTAGE
                ? "O desconto percentual deve estar entre 1% e 70%."
                : "O desconto fixo deve ser de pelo menos R$ 1,00 por diária.",
        );
    }
    if (terms.validFrom > terms.validUntil) {
        throw new ValidationError(
            "O fim da validade deve ser igual ou posterior ao início.",
        );
    }
    if (terms.stayFrom > terms.stayUntil) {
        throw new ValidationError(
            "O fim do período de hospedagem deve ser igual ou posterior ao início.",
        );
    }
}

export function isPromotionExpired({ validUntil }, today) {
    return validUntil < today;
}

export function resolvePromotionStatus(promotion, today) {
    if (isPromotionExpired(promotion, today)) {
        return PROMOTION_STATUSES.EXPIRED;
    }
    if (!promotion.isActive) {
        return PROMOTION_STATUSES.INACTIVE;
    }
    return promotion.validFrom > today
        ? PROMOTION_STATUSES.SCHEDULED
        : PROMOTION_STATUSES.ACTIVE;
}
