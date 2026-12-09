import { DiscountType } from "../generated/prisma/enums.ts";

export const DISCOUNT_TYPES = Object.freeze({ ...DiscountType });

export const MIN_PERCENTAGE_DISCOUNT = 1;

export const MAX_PERCENTAGE_DISCOUNT = 70;

export const MIN_FIXED_DISCOUNT = "1.00";

export const MIN_NIGHTLY_PRICE_AFTER_DISCOUNT = "1.00";
