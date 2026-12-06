import { RESERVATION } from "../constants/reservation.js";
import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../constants/reservation-statuses.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { isUniqueConstraintViolation } from "../lib/prisma-errors.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import {
    canManageHotel,
    canViewHotel,
} from "../modules/hotels/hotel-access.js";
import { assignGuestsToRooms } from "../modules/reservations/guest-rules.js";
import { generateReservationCode } from "../modules/reservations/reservation-code.js";
import {
    buildReservationCreatedEvent,
    noopReservationEventPublisher,
} from "../modules/reservations/reservation-events.js";
import { validateStay } from "../modules/reservations/stay-rules.js";
import { hotelRepository as defaultHotelRepository } from "../repositories/hotel-repository.js";
import { reservationRepository as defaultReservationRepository } from "../repositories/reservation-repository.js";
import { availabilityService as defaultAvailabilityService } from "./availability-service.js";
import { pricingService as defaultPricingService } from "./pricing-service.js";
import { reservationHoldService as defaultReservationHoldService } from "./reservation-hold-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
    zonedDateTimeToDate,
} from "../utils/calendar-date.js";
import { toDecimalString } from "../utils/money.js";
import { dateToTimeOfDay } from "../utils/time-of-day.js";

const START_OF_DAY = "00:00";

function toMoney(record) {
    return {
        subtotalAmount: toDecimalString(record.subtotalAmount),
        discountAmount: toDecimalString(record.discountAmount),
        grossAmount: toDecimalString(record.grossAmount),
        serviceFee: toDecimalString(record.serviceFee),
        platformCommission: toDecimalString(record.platformCommission),
    };
}

function toPublicRoom(room) {
    return {
        id: room.id,
        roomId: room.roomId,
        roomNumber: room.roomNumberSnapshot,
        roomTypeName: room.roomTypeNameSnapshot,
        unitName: room.unitNameSnapshot,
        status: room.status,
        basePrice: toDecimalString(room.basePriceSnapshot),
        ...toMoney(room),
        totalPrice: toDecimalString(room.totalPrice),
        nights: room.nights.map((night) => ({
            stayDate: dateToCalendarDate(night.stayDate),
            appliedPrice: toDecimalString(night.appliedPrice),
            priceSource: night.priceSource,
        })),
        guests: room.guests.map((guest) => ({
            id: guest.id,
            fullName: guest.fullName,
            birthDate: dateToCalendarDate(guest.birthDate),
        })),
    };
}

export function toPublicReservation(reservation) {
    return {
        id: reservation.id,
        code: reservation.code,
        status: reservation.status,
        checkIn: dateToCalendarDate(reservation.checkIn),
        checkOut: dateToCalendarDate(reservation.checkOut),
        holdExpiresAt: reservation.holdExpiresAt?.toISOString() ?? null,
        totals: {
            ...toMoney(reservation),
            totalAmount: toDecimalString(reservation.totalAmount),
        },
        rooms: reservation.rooms.map(toPublicRoom),
        createdAt: reservation.createdAt.toISOString(),
    };
}

function findReservationUnit(reservation) {
    return reservation.rooms[0]?.room?.unit ?? null;
}

function toReservationDetail(reservation) {
    const unit = findReservationUnit(reservation);
    return {
        ...toPublicReservation(reservation),
        unit: unit ? { id: unit.id, name: unit.name } : null,
        hotel: unit ? { id: unit.hotel.id, name: unit.hotel.name } : null,
    };
}

function toReservationSummary(reservation) {
    const unit = findReservationUnit(reservation);
    return {
        id: reservation.id,
        code: reservation.code,
        status: reservation.status,
        checkIn: dateToCalendarDate(reservation.checkIn),
        checkOut: dateToCalendarDate(reservation.checkOut),
        totalAmount: toDecimalString(reservation.totalAmount),
        roomCount: reservation._count.rooms,
        unit: unit ? { id: unit.id, name: unit.name } : null,
        hotel: unit ? { id: unit.hotel.id, name: unit.hotel.name } : null,
        createdAt: reservation.createdAt.toISOString(),
    };
}

function toPeriodFilter({ from, to }) {
    if (!from || !to) {
        return {};
    }
    return { from: calendarDateToDate(from), to: calendarDateToDate(to) };
}

function createReservationNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.RESERVATION_NOT_FOUND,
        "Reserva não encontrada.",
    );
}

function createHotelNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.HOTEL_NOT_FOUND,
        "Hotel não encontrado.",
    );
}

function buildRoomData(room, quote, guests) {
    return {
        roomId: room.id,
        roomTypeNameSnapshot: room.roomType.name,
        roomNumberSnapshot: room.number,
        unitNameSnapshot: room.unit.name,
        basePriceSnapshot: quote.basePrice,
        subtotalAmount: quote.subtotalAmount,
        promotionId: quote.promotion?.id ?? null,
        promotionNameSnapshot: quote.promotion?.name ?? null,
        discountTypeSnapshot: quote.promotion?.discountType ?? null,
        discountValueSnapshot: quote.promotion?.discountValue ?? null,
        discountAmount: quote.discountAmount,
        grossAmount: quote.grossAmount,
        serviceFee: quote.serviceFee,
        platformCommission: quote.platformCommission,
        totalPrice: quote.totalPrice,
        status: RESERVATION_ROOM_STATUSES.PENDING_PAYMENT,
        nights: {
            create: quote.nights.map((night) => ({
                stayDate: calendarDateToDate(night.stayDate),
                appliedPrice: night.appliedPrice,
                priceSource: night.priceSource,
            })),
        },
        guests: {
            create: guests.map((guest) => ({
                fullName: guest.fullName,
                cpf: guest.cpf,
                birthDate: calendarDateToDate(guest.birthDate),
            })),
        },
    };
}

function isRecoverableCreateError(error) {
    return (
        isUniqueConstraintViolation(error) ||
        (error instanceof ConflictError &&
            error.code === ERROR_CODES.ROOM_NOT_AVAILABLE)
    );
}

export function createReservationService({
    reservationRepository = defaultReservationRepository,
    hotelRepository = defaultHotelRepository,
    reservationHoldService = defaultReservationHoldService,
    availabilityService = defaultAvailabilityService,
    pricingService = defaultPricingService,
    transactionRunner = defaultTransactionRunner,
    reservationEvents = noopReservationEventPublisher,
    generateCode = generateReservationCode,
    clock = () => new Date(),
    timeZone = BUSINESS_TIME_ZONE,
    maxAttempts = RESERVATION.maxCreateAttempts,
    logger = defaultLogger,
} = {}) {
    async function publishEvent(event) {
        try {
            await reservationEvents.publish(event);
        } catch (error) {
            logger.error("Failed to publish reservation event", {
                type: event.type,
                error: serializeError(error),
            });
        }
    }

    async function loadBookingRooms(roomIds, client) {
        const rooms = await reservationRepository.findRoomsForBooking(
            roomIds,
            client,
        );
        if (rooms.length !== roomIds.length) {
            throw new NotFoundError(
                ERROR_CODES.ROOM_NOT_FOUND,
                "Room not found.",
            );
        }
        return rooms;
    }

    function assertValidStay(hold, unit, now) {
        validateStay({
            checkIn: zonedDateTimeToDate(
                hold.checkIn,
                dateToTimeOfDay(unit.checkInTime),
                timeZone,
            ),
            checkOut: zonedDateTimeToDate(
                hold.checkOut,
                START_OF_DAY,
                timeZone,
            ),
            now,
        });
    }

    async function insertReservation(user, hold, guests, client) {
        const range = {
            checkIn: calendarDateToDate(hold.checkIn),
            checkOut: calendarDateToDate(hold.checkOut),
        };
        await availabilityService.assertRoomsAvailable(
            hold.roomIds,
            range,
            client,
        );
        const rooms = await loadBookingRooms(hold.roomIds, client);
        const now = clock();
        assertValidStay(hold, rooms[0].unit, now);
        const assignments = assignGuestsToRooms({
            guests,
            rooms: rooms.map((room) => ({
                id: room.id,
                number: room.number,
                maxGuests: room.roomType.maxGuests,
            })),
            checkIn: hold.checkIn,
            today: getCalendarDateInTimeZone(now, timeZone),
        });
        const quote = await pricingService.quoteStay(
            {
                roomIds: hold.roomIds,
                checkIn: hold.checkIn,
                checkOut: hold.checkOut,
            },
            client,
        );
        const quotesByRoomId = new Map(
            quote.rooms.map((item) => [item.roomId, item]),
        );
        const guestsByRoomId = new Map(
            assignments.map((item) => [item.roomId, item.guests]),
        );
        return reservationRepository.create(
            {
                userId: user.id,
                holdId: hold.holdId,
                code: generateCode(),
                checkIn: range.checkIn,
                checkOut: range.checkOut,
                status: RESERVATION_STATUSES.PENDING_PAYMENT,
                ...quote.totals,
                holdExpiresAt: new Date(hold.expiresAt),
                rooms: {
                    create: rooms.map((room) =>
                        buildRoomData(
                            room,
                            quotesByRoomId.get(room.id),
                            guestsByRoomId.get(room.id),
                        ),
                    ),
                },
            },
            client,
        );
    }

    async function createWithRetry(user, hold, guests, attempt = 1) {
        try {
            const reservation = await transactionRunner.run((client) =>
                insertReservation(user, hold, guests, client),
            );
            return { reservation, isCreated: true };
        } catch (error) {
            if (!isRecoverableCreateError(error)) {
                throw error;
            }
            const existing = await reservationRepository.findByHoldId(
                user.id,
                hold.holdId,
            );
            if (existing) {
                return { reservation: existing, isCreated: false };
            }
            if (!isUniqueConstraintViolation(error) || attempt >= maxAttempts) {
                throw error;
            }
            return createWithRetry(user, hold, guests, attempt + 1);
        }
    }

    async function createReservation(user, { holdId, guests }) {
        const existing = await reservationRepository.findByHoldId(
            user.id,
            holdId,
        );
        if (existing) {
            return {
                reservation: toPublicReservation(existing),
                isCreated: false,
            };
        }
        const hold = await reservationHoldService.getActiveHold(user, holdId);
        const { reservation, isCreated } = await createWithRetry(
            user,
            hold,
            guests,
        );
        if (isCreated) {
            await publishEvent(
                buildReservationCreatedEvent({
                    reservationId: reservation.id,
                    userId: user.id,
                    code: reservation.code,
                    occurredAt: clock(),
                }),
            );
        }
        return { reservation: toPublicReservation(reservation), isCreated };
    }

    function canViewReservation(user, reservation) {
        if (reservation.userId === user.id) {
            return true;
        }
        const unit = findReservationUnit(reservation);
        return Boolean(unit) && canViewHotel(user, unit.hotel);
    }

    async function getReservation(user, reservationId) {
        const reservation =
            await reservationRepository.findByIdWithHotel(reservationId);
        if (!reservation || !canViewReservation(user, reservation)) {
            throw createReservationNotFoundError();
        }
        return toReservationDetail(reservation);
    }

    async function listCustomerReservations(user, { page, pageSize, status }) {
        const filters = { status };
        const [reservations, total] = await Promise.all([
            reservationRepository.listByUser(
                user.id,
                filters,
                getSkipTake({ page, pageSize }),
            ),
            reservationRepository.countByUser(user.id, filters),
        ]);
        return {
            items: reservations.map(toReservationSummary),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    async function listHotelReservations(
        user,
        hotelId,
        { page, pageSize, status, unitId, from, to },
    ) {
        const hotel = await hotelRepository.findById(hotelId);
        if (!hotel || !canManageHotel(user, hotel)) {
            throw createHotelNotFoundError();
        }
        const filters = { status, unitId, ...toPeriodFilter({ from, to }) };
        const [reservations, total] = await Promise.all([
            reservationRepository.listByHotel(
                hotelId,
                filters,
                getSkipTake({ page, pageSize }),
            ),
            reservationRepository.countByHotel(hotelId, filters),
        ]);
        return {
            items: reservations.map(toReservationSummary),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    return Object.freeze({
        createReservation,
        getReservation,
        listCustomerReservations,
        listHotelReservations,
    });
}

export const reservationService = createReservationService();
