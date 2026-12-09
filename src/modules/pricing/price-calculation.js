import { Decimal } from "../../generated/prisma/internal/prismaNamespace.ts";
import { PRICE_SOURCES } from "../../constants/pricing.js";
import { ERROR_CODES, ValidationError } from "../../lib/errors.js";
import { calculatePlatformFees } from "../payments/payment-rules.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
} from "../../utils/calendar-date.js";
import { floorToCents, toDecimalString } from "../../utils/money.js";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ZERO = new Decimal(0);

const NO_PROMOTION = Object.freeze({ promotion: null, discountAmount: ZERO });

export function applyNoPromotion() {
    return NO_PROMOTION;
}

export function listStayDates(checkIn, checkOut) {
    if (checkOut <= checkIn) {
        throw new ValidationError(
            "Check-out must be after check-in.",
            ERROR_CODES.INVALID_BOOKING_PERIOD,
        );
    }
    const dates = [];
    const end = calendarDateToDate(checkOut).getTime();
    for (
        let time = calendarDateToDate(checkIn).getTime();
        time < end;
        time += MS_PER_DAY
    ) {
        dates.push(dateToCalendarDate(new Date(time)));
    }
    return dates;
}

function isDateInPeriod(date, period) {
    return period.startDate <= date && date <= period.endDate;
}

export function resolveBasePrice({ roomPrice, roomTypePrice }) {
    if (roomPrice !== null && roomPrice !== undefined) {
        return { price: new Decimal(roomPrice), source: PRICE_SOURCES.ROOM };
    }
    return {
        price: new Decimal(roomTypePrice),
        source: PRICE_SOURCES.ROOM_TYPE,
    };
}

export function resolveNightPrice(date, { periods = [], ...basePrices }) {
    const period = periods.find((candidate) => isDateInPeriod(date, candidate));
    if (period) {
        return {
            price: new Decimal(period.price),
            source: PRICE_SOURCES.PERIOD,
        };
    }
    return resolveBasePrice(basePrices);
}

function clampDiscount(discountAmount, subtotal) {
    const discount = floorToCents(discountAmount ?? ZERO);
    if (discount.lessThan(ZERO)) {
        return ZERO;
    }
    return Decimal.min(discount, subtotal);
}

export function sumAmounts(values) {
    return values.reduce((total, value) => total.plus(value), ZERO);
}

function calculateItemAmounts(subtotal, discountAmount) {
    const discount = clampDiscount(discountAmount, subtotal);
    const gross = subtotal.minus(discount);
    const { serviceFee, platformCommission } = calculatePlatformFees(gross);
    return {
        subtotal,
        discount,
        gross,
        serviceFee,
        platformCommission,
        total: gross.plus(serviceFee),
    };
}

export function calculateUndiscountedTotal(subtotalAmount) {
    const subtotal = floorToCents(subtotalAmount);
    return toDecimalString(calculateItemAmounts(subtotal, ZERO).total);
}

export function calculateRoomQuote(
    room,
    stayDates,
    applyPromotion = applyNoPromotion,
) {
    const nights = stayDates.map((stayDate) => {
        const { price, source } = resolveNightPrice(stayDate, room);
        return { stayDate, price: floorToCents(price), source };
    });
    const subtotal = sumAmounts(nights.map((night) => night.price));
    const {
        promotion,
        discountAmount,
        nightDiscounts = [],
    } = applyPromotion({
        room,
        roomId: room.roomId,
        stayDates,
        subtotalAmount: subtotal,
        nights,
    });
    const amounts = calculateItemAmounts(subtotal, discountAmount);
    return {
        roomId: room.roomId,
        basePrice: toDecimalString(resolveBasePrice(room).price),
        nights: nights.map((night, index) => ({
            stayDate: night.stayDate,
            appliedPrice: toDecimalString(night.price),
            priceSource: night.source,
            discountAmount: toDecimalString(nightDiscounts[index] ?? ZERO),
        })),
        promotion,
        subtotalAmount: toDecimalString(amounts.subtotal),
        discountAmount: toDecimalString(amounts.discount),
        grossAmount: toDecimalString(amounts.gross),
        serviceFee: toDecimalString(amounts.serviceFee),
        platformCommission: toDecimalString(amounts.platformCommission),
        totalPrice: toDecimalString(amounts.total),
    };
}

function sumField(items, field) {
    return toDecimalString(sumAmounts(items.map((item) => item[field])));
}

export function calculateReservationTotals(items) {
    return {
        subtotalAmount: sumField(items, "subtotalAmount"),
        discountAmount: sumField(items, "discountAmount"),
        grossAmount: sumField(items, "grossAmount"),
        serviceFee: sumField(items, "serviceFee"),
        platformCommission: sumField(items, "platformCommission"),
        totalAmount: sumField(items, "totalPrice"),
    };
}
