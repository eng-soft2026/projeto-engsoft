import { DiscountType } from "../generated/prisma/enums.ts";

export const DISCOUNT_TYPES = Object.freeze({ ...DiscountType });

export const MIN_PERCENTAGE_DISCOUNT = 1;

export const MAX_PERCENTAGE_DISCOUNT = 70;

export const MIN_FIXED_DISCOUNT = "1.00";

export const MIN_NIGHTLY_PRICE_AFTER_DISCOUNT = "1.00";

export const PROMOTION_TARGET_TYPES = Object.freeze({
    HOTEL: "HOTEL",
    UNIT: "UNIT",
    ROOM_TYPE: "ROOM_TYPE",
    ROOM: "ROOM",
});

export const PROMOTION_STATUSES = Object.freeze({
    SCHEDULED: "SCHEDULED",
    ACTIVE: "ACTIVE",
    EXPIRED: "EXPIRED",
    INACTIVE: "INACTIVE",
});

export const MAX_PROMOTION_NAME_LENGTH = 150;

export const MAX_PROMOTION_MINIMUM_NIGHTS = 365;

export const MAX_PROMOTION_USAGE_LIMIT = 1000000;

export const MAX_PROMOTION_TARGETS = 100;
