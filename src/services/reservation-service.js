import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../constants/audit.js";
import { PAYMENT_METHODS } from "../constants/payment.js";
import { RESERVATION } from "../constants/reservation.js";
import { RESERVATION_HOLD } from "../constants/reservation-hold.js";
import {
    RESERVATION_ROOM_STATUSES,
    RESERVATION_STATUSES,
} from "../constants/reservation-statuses.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { USER_ROLES } from "../constants/user-roles.js";
import {
    ConflictError,
    ERROR_CODES,
    ForbiddenError,
    NotFoundError,
    ValidationError,
} from "../lib/errors.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import {
    appMetrics as defaultMetrics,
    RESERVATION_METRIC_EVENTS,
} from "../lib/metrics.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { isUniqueConstraintViolation } from "../lib/prisma-errors.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import {
    auditLogger as defaultAuditLogger,
    normalizeAuditReason,
} from "../modules/audit/audit-logger.js";
import { availabilityCache as defaultAvailabilityCache } from "../modules/availability/availability-cache.js";
import { getMaxInstallments } from "../modules/payments/payment-rules.js";
import {
    canManageHotel,
    canViewHotel,
} from "../modules/hotels/hotel-access.js";
import {
    evaluateCancellation,
    resolveCustomerRefundDeadline,
} from "../modules/reservations/cancellation-rules.js";
import {
    assertReservationChangeable,
    CHANGE_CANCELLATION_REASON,
    RESERVATION_CHANGE_TYPES,
    resolveChangeType,
} from "../modules/reservations/change-rules.js";
import { assignGuestsToRooms } from "../modules/reservations/guest-rules.js";
import { generateReservationCode } from "../modules/reservations/reservation-code.js";
import {
    buildOverbookingLimitReachedEvent,
    buildRefundRequestedEvent,
    buildReservationChangedEvent,
    buildReservationCreatedEvent,
    buildReservationRoomCancelledEvent,
    noopReservationEventPublisher,
    reservationEventPublisher,
} from "../modules/reservations/reservation-events.js";
import {
    assertReservationRoomTransition,
    assertReservationTransition,
    createInvalidReservationStatusError,
} from "../modules/reservations/reservation-status-machine.js";
import { validateStay } from "../modules/reservations/stay-rules.js";
import { hotelRepository as defaultHotelRepository } from "../repositories/hotel-repository.js";
import {
    CANCELLABLE_ROOM_STATUSES,
    reservationRepository as defaultReservationRepository,
} from "../repositories/reservation-repository.js";
import { availabilityService as defaultAvailabilityService } from "./availability-service.js";
import { overbookingService as defaultOverbookingService } from "./overbooking-service.js";
import { pricingService as defaultPricingService } from "./pricing-service.js";
import { reservationHoldService as defaultReservationHoldService } from "./reservation-hold-service.js";
import { noopRefundService, refundService } from "./refund-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
    zonedDateTimeToDate,
} from "../utils/calendar-date.js";
import { toDecimalString } from "../utils/money.js";
import { dateToTimeOfDay } from "../utils/time-of-day.js";

const START_OF_DAY = "00:00";
const MS_PER_SECOND = 1000;
const ZERO_AMOUNT = "0.00";

const STAY_OUTCOMES = Object.freeze({
    NO_SHOW: Object.freeze({
        status: RESERVATION_STATUSES.NO_SHOW,
        roomStatus: RESERVATION_ROOM_STATUSES.NO_SHOW,
        dateField: "checkIn",
        timeField: "checkInTime",
        tooEarlyMessage:
            "O no-show só pode ser registrado a partir do horário de check-in.",
    }),
    COMPLETED: Object.freeze({
        status: RESERVATION_STATUSES.COMPLETED,
        roomStatus: RESERVATION_ROOM_STATUSES.COMPLETED,
        dateField: "checkOut",
        timeField: "checkOutTime",
        tooEarlyMessage:
            "A estadia só pode ser concluída a partir do horário de check-out.",
    }),
});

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
        maxInstallments: getMaxInstallments({
            method: PAYMENT_METHODS.CREDIT_CARD,
            grossAmount: reservation.grossAmount,
        }),
        rooms: reservation.rooms.map(toPublicRoom),
        createdAt: reservation.createdAt.toISOString(),
    };
}

function findReservationUnit(reservation) {
    return reservation.rooms[0]?.room?.unit ?? null;
}

function toReservationUnit(unit) {
    return {
        id: unit.id,
        name: unit.name,
        checkInTime: dateToTimeOfDay(unit.checkInTime),
        checkOutTime: dateToTimeOfDay(unit.checkOutTime),
    };
}

function toReservationDetailRoom(room) {
    return {
        ...toPublicRoom(room),
        review: room.review ? { id: room.review.id } : null,
    };
}

function toReservationDetail(reservation) {
    const unit = findReservationUnit(reservation);
    return {
        ...toPublicReservation(reservation),
        rooms: reservation.rooms.map(toReservationDetailRoom),
        unit: unit ? toReservationUnit(unit) : null,
        hotel: unit ? { id: unit.hotel.id, name: unit.hotel.name } : null,
    };
}

export function toReservationSummary(reservation) {
    const unit = findReservationUnit(reservation);
    return {
        id: reservation.id,
        code: reservation.code,
        status: reservation.status,
        checkIn: dateToCalendarDate(reservation.checkIn),
        checkOut: dateToCalendarDate(reservation.checkOut),
        holdExpiresAt: reservation.holdExpiresAt?.toISOString() ?? null,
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

function createReservationRoomNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.RESERVATION_ROOM_NOT_FOUND,
        "Quarto não encontrado nesta reserva.",
    );
}

function isCancellableRoom(room) {
    return CANCELLABLE_ROOM_STATUSES.includes(room.status);
}

function canCancelReservation(user, reservation) {
    if (user.role === USER_ROLES.CUSTOMER) {
        return reservation.userId === user.id;
    }
    const hotel = reservation.rooms[0]?.room?.unit?.hotel;
    return Boolean(hotel) && canManageHotel(user, hotel);
}

function isReservationOwner(user, reservation) {
    return reservation.userId === user.id;
}

function canAccessAnyReservation() {
    return true;
}

function assertAdmin(user) {
    if (user.role !== USER_ROLES.ADMIN) {
        throw new ForbiddenError(
            "Você não tem permissão para acessar este recurso.",
        );
    }
}

function toAuditSnapshot(reservation) {
    const activeRooms = reservation.rooms.filter(isCancellableRoom);
    return {
        status: reservation.status,
        checkIn: dateToCalendarDate(reservation.checkIn),
        checkOut: dateToCalendarDate(reservation.checkOut),
        totalAmount: toDecimalString(reservation.totalAmount),
        roomIds: activeRooms.map(({ roomId }) => roomId),
        guestCount: activeRooms.reduce(
            (total, room) => total + room._count.guests,
            0,
        ),
    };
}

function resolveStatusAfterCancellation(reservation, cancelledRoomId) {
    const hasActiveRoom = reservation.rooms.some(
        (room) => room.id !== cancelledRoomId && isCancellableRoom(room),
    );
    return hasActiveRoom
        ? RESERVATION_STATUSES.PARTIALLY_CANCELLED
        : RESERVATION_STATUSES.CANCELLED;
}

function resolveRefundAmount(room, isRefundable) {
    const isPaid = room.status === RESERVATION_ROOM_STATUSES.CONFIRMED;
    if (!isRefundable || !isPaid || room.totalPrice.lte(0)) {
        return null;
    }
    return toDecimalString(room.totalPrice);
}

function toRefundRequest(room, amount) {
    return {
        reservationRoomId: room.id,
        createdAt: room.createdAt,
        amount,
    };
}

function toGuestData(guest) {
    return {
        fullName: guest.fullName,
        cpf: guest.cpf,
        birthDate: calendarDateToDate(guest.birthDate),
    };
}

function toGuestCapacityRoom(reservationRoom) {
    return {
        id: reservationRoom.roomId,
        number: reservationRoom.roomNumberSnapshot,
        maxGuests: reservationRoom.room.roomType.maxGuests,
    };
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
        guests: { create: guests.map(toGuestData) },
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
    overbookingService = defaultOverbookingService,
    pricingService = defaultPricingService,
    transactionRunner = defaultTransactionRunner,
    auditLogger = defaultAuditLogger,
    reservationEvents = noopReservationEventPublisher,
    refunds = noopRefundService,
    availabilityCache = defaultAvailabilityCache,
    generateCode = generateReservationCode,
    clock = () => new Date(),
    timeZone = BUSINESS_TIME_ZONE,
    maxAttempts = RESERVATION.maxCreateAttempts,
    logger = defaultLogger,
    metrics = defaultMetrics,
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

    async function publishOverbookingAlert(unitId, reservationId, nights) {
        if (nights.length === 0) {
            return;
        }
        await publishEvent(
            buildOverbookingLimitReachedEvent({
                unitId,
                reservationId,
                nights,
                occurredAt: clock(),
            }),
        );
    }

    async function insertReservation(user, hold, guests, client) {
        const range = {
            checkIn: calendarDateToDate(hold.checkIn),
            checkOut: calendarDateToDate(hold.checkOut),
        };
        await overbookingService.lockUnit(hold.unitId, client);
        await availabilityService.assertRoomsAvailable(
            hold.roomIds,
            range,
            client,
        );
        const { limitReachedNights } =
            await overbookingService.assertWithinCommercialLimit(
                { unitId: hold.unitId, range, roomIds: hold.roomIds },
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
        const reservation = await reservationRepository.create(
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
        return { reservation, limitReachedNights };
    }

    async function createWithRetry(user, hold, guests, attempt = 1) {
        try {
            const { reservation, limitReachedNights } =
                await transactionRunner.run((client) =>
                    insertReservation(user, hold, guests, client),
                );
            return { reservation, isCreated: true, limitReachedNights };
        } catch (error) {
            if (!isRecoverableCreateError(error)) {
                throw error;
            }
            const existing = await reservationRepository.findByHoldId(
                user.id,
                hold.holdId,
            );
            if (existing) {
                return {
                    reservation: existing,
                    isCreated: false,
                    limitReachedNights: [],
                };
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
        const { reservation, isCreated, limitReachedNights } =
            await createWithRetry(user, hold, guests);
        if (isCreated) {
            metrics.recordReservations(RESERVATION_METRIC_EVENTS.CREATED);
            await availabilityCache.invalidateUnits([hold.unitId]);
            await publishEvent(
                buildReservationCreatedEvent({
                    reservationId: reservation.id,
                    userId: user.id,
                    code: reservation.code,
                    occurredAt: clock(),
                }),
            );
            await publishOverbookingAlert(
                hold.unitId,
                reservation.id,
                limitReachedNights,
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
        return {
            ...toReservationDetail(reservation),
            cancellationPolicy: buildCancellationPolicy(reservation, clock()),
        };
    }

    function buildCancellationPolicy(reservation, now) {
        const unit = findReservationUnit(reservation);
        if (!unit) {
            return null;
        }
        const checkInAt = zonedDateTimeToDate(
            dateToCalendarDate(reservation.checkIn),
            dateToTimeOfDay(unit.checkInTime),
            timeZone,
        );
        const refundDeadline = resolveCustomerRefundDeadline(checkInAt);
        return {
            refundDeadline: refundDeadline.toISOString(),
            isRefundable: now.getTime() <= refundDeadline.getTime(),
        };
    }

    function buildCustomerTabFilter(tab) {
        if (!tab) {
            return {};
        }
        const now = clock();
        const today = getCalendarDateInTimeZone(now, timeZone);
        return { tab, today: calendarDateToDate(today), now };
    }

    async function listCustomerReservations(
        user,
        { page, pageSize, status, tab },
    ) {
        const filters = { status, ...buildCustomerTabFilter(tab) };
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

    function resolveCheckInInstant(reservation, room) {
        return zonedDateTimeToDate(
            dateToCalendarDate(reservation.checkIn),
            dateToTimeOfDay(room.room.unit.checkInTime),
            timeZone,
        );
    }

    async function loadCancellationTarget(
        user,
        reservationId,
        reservationRoomId,
        client,
    ) {
        await reservationRepository.lockForUpdate(reservationId, client);
        const reservation = await reservationRepository.findForCancellation(
            reservationId,
            client,
        );
        if (!reservation || !canCancelReservation(user, reservation)) {
            throw createReservationNotFoundError();
        }
        const room = reservation.rooms.find(
            ({ id }) => id === reservationRoomId,
        );
        if (!room) {
            throw createReservationRoomNotFoundError();
        }
        return { reservation, room };
    }

    async function cancelRoomInTransaction(user, reservationId, input, now) {
        return transactionRunner.run(async (client) => {
            const { reservation, room } = await loadCancellationTarget(
                user,
                reservationId,
                input.reservationRoomId,
                client,
            );
            if (room.status === RESERVATION_ROOM_STATUSES.CANCELLED) {
                return { reservation, cancellation: null };
            }
            if (!isCancellableRoom(room)) {
                throw new ConflictError(
                    ERROR_CODES.RESERVATION_CANNOT_BE_CANCELLED,
                    "Este quarto não pode mais ser cancelado.",
                );
            }
            const { isRefundable } = evaluateCancellation({
                requestedByRole: user.role,
                checkIn: resolveCheckInInstant(reservation, room),
                now,
            });
            await reservationRepository.cancelRoomIfActive(
                {
                    reservationRoomId: room.id,
                    cancelledAt: now,
                    reason: input.reason,
                    cancelledByUserId: user.id,
                },
                client,
            );
            const status = resolveStatusAfterCancellation(reservation, room.id);
            await reservationRepository.updateStatus(
                reservation.id,
                status,
                client,
            );
            const refundAmount = resolveRefundAmount(room, isRefundable);
            const refundIds = refundAmount
                ? await refunds.requestRoomRefunds(
                      reservation.id,
                      [toRefundRequest(room, refundAmount)],
                      client,
                  )
                : [];
            return {
                reservation,
                cancellation: {
                    reservationRoomId: room.id,
                    reservationStatus: status,
                    refundAmount,
                    refundIds,
                },
            };
        });
    }

    async function publishCancellationEvents(
        user,
        reservation,
        cancellation,
        reason,
    ) {
        const occurredAt = clock();
        await publishEvent(
            buildReservationRoomCancelledEvent({
                reservationId: reservation.id,
                reservationRoomId: cancellation.reservationRoomId,
                userId: reservation.userId,
                cancelledByUserId: user.id,
                cancelledByRole: user.role,
                reservationStatus: cancellation.reservationStatus,
                reason,
                occurredAt,
            }),
        );
        if (!cancellation.refundAmount) {
            return;
        }
        await publishEvent(
            buildRefundRequestedEvent({
                reservationId: reservation.id,
                reservationRoomId: cancellation.reservationRoomId,
                userId: reservation.userId,
                amount: cancellation.refundAmount,
                occurredAt,
            }),
        );
    }

    async function cancelReservationRoom(user, reservationId, input) {
        const { reservation, cancellation } = await cancelRoomInTransaction(
            user,
            reservationId,
            input,
            clock(),
        );
        if (cancellation) {
            if (
                cancellation.reservationStatus ===
                RESERVATION_STATUSES.CANCELLED
            ) {
                metrics.recordReservations(RESERVATION_METRIC_EVENTS.CANCELLED);
            }
            await availabilityCache.invalidateUnits([
                findReservationUnit(reservation).id,
            ]);
            await refunds.dispatchRefunds(cancellation.refundIds);
            await publishCancellationEvents(
                user,
                reservation,
                cancellation,
                input.reason,
            );
        }
        const detail =
            await reservationRepository.findByIdWithHotel(reservationId);
        return {
            reservation: toReservationDetail(detail),
            cancellation: {
                reservationRoomId: input.reservationRoomId,
                isAlreadyCancelled: !cancellation,
                isRefundable: Boolean(cancellation?.refundAmount),
                refundAmount: cancellation?.refundAmount ?? ZERO_AMOUNT,
            },
        };
    }

    function buildGuestAssignments(guests, rooms, checkIn, now) {
        const assignments = assignGuestsToRooms({
            guests,
            rooms,
            checkIn,
            today: getCalendarDateInTimeZone(now, timeZone),
        });
        return new Map(assignments.map((item) => [item.roomId, item.guests]));
    }

    async function loadChangeTarget(
        user,
        reservationId,
        now,
        client,
        canAccess,
    ) {
        await reservationRepository.lockForUpdate(reservationId, client);
        const reservation = await reservationRepository.findForChange(
            reservationId,
            client,
        );
        if (!reservation || !canAccess(user, reservation)) {
            throw createReservationNotFoundError();
        }
        const activeRooms = reservation.rooms.filter(isCancellableRoom);
        assertReservationChangeable({
            status: reservation.status,
            activeRoomCount: activeRooms.length,
            checkIn: activeRooms[0]
                ? resolveCheckInInstant(reservation, activeRooms[0])
                : null,
            now,
        });
        return { reservation, activeRooms };
    }

    async function changeGuests(target, guests, now, client) {
        const { reservation, activeRooms } = target;
        const guestsByRoomId = buildGuestAssignments(
            guests,
            activeRooms.map(toGuestCapacityRoom),
            dateToCalendarDate(reservation.checkIn),
            now,
        );
        await reservationRepository.replaceGuests(
            {
                reservationRoomIds: activeRooms.map(({ id }) => id),
                guests: activeRooms.flatMap((reservationRoom) =>
                    guestsByRoomId.get(reservationRoom.roomId).map((guest) => ({
                        ...toGuestData(guest),
                        reservationRoomId: reservationRoom.id,
                    })),
                ),
                replacedAt: now,
            },
            client,
        );
        return { reservationStatus: reservation.status, refunds: [] };
    }

    function assertSameUnit(rooms, activeRooms) {
        const unitId = activeRooms[0].room.unit.id;
        if (rooms.some((room) => room.unit.id !== unitId)) {
            throw new ValidationError(
                "Os quartos devem ser da mesma unidade da reserva.",
            );
        }
    }

    function listRefundableRooms(activeRooms) {
        return activeRooms
            .map((room) => ({
                room,
                amount: resolveRefundAmount(room, true),
            }))
            .filter(({ amount }) => amount !== null);
    }

    async function changeStay(user, target, input, now, client) {
        const { reservation, activeRooms } = target;
        const roomIds = [...new Set(input.roomIds)].sort();
        const range = {
            checkIn: calendarDateToDate(input.checkIn),
            checkOut: calendarDateToDate(input.checkOut),
        };
        await availabilityService.assertRoomsAvailable(roomIds, range, client, {
            excludeReservationId: reservation.id,
        });
        const rooms = await loadBookingRooms(roomIds, client);
        assertSameUnit(rooms, activeRooms);
        const { limitReachedNights } =
            await overbookingService.assertWithinCommercialLimit(
                {
                    unitId: rooms[0].unit.id,
                    range,
                    roomIds,
                    excludeReservationId: reservation.id,
                },
                client,
            );
        assertValidStay(input, rooms[0].unit, now);
        const guestsByRoomId = buildGuestAssignments(
            input.guests,
            rooms.map((room) => ({
                id: room.id,
                number: room.number,
                maxGuests: room.roomType.maxGuests,
            })),
            input.checkIn,
            now,
        );
        const quote = await pricingService.quoteStay(
            { roomIds, checkIn: input.checkIn, checkOut: input.checkOut },
            client,
        );
        const quotesByRoomId = new Map(
            quote.rooms.map((item) => [item.roomId, item]),
        );
        await reservationRepository.cancelRoomsForChange(
            {
                reservationRoomIds: activeRooms.map(({ id }) => id),
                cancelledAt: now,
                reason: CHANGE_CANCELLATION_REASON,
                cancelledByUserId: user.id,
            },
            client,
        );
        await reservationRepository.applyStayChange(
            reservation.id,
            {
                ...range,
                status: RESERVATION_STATUSES.PENDING_PAYMENT,
                ...quote.totals,
                holdExpiresAt: new Date(
                    now.getTime() + RESERVATION_HOLD.ttlSeconds * MS_PER_SECOND,
                ),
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
        const refundableRooms = listRefundableRooms(activeRooms);
        const refundIds = await refunds.requestRoomRefunds(
            reservation.id,
            refundableRooms.map(({ room, amount }) =>
                toRefundRequest(room, amount),
            ),
            client,
        );
        return {
            reservationStatus: RESERVATION_STATUSES.PENDING_PAYMENT,
            refunds: refundableRooms.map(({ room, amount }) => ({
                reservationRoomId: room.id,
                amount,
            })),
            refundIds,
            unitId: rooms[0].unit.id,
            limitReachedNights,
        };
    }

    async function publishChangeEvents(reservation, changeType, change) {
        const occurredAt = clock();
        await publishEvent(
            buildReservationChangedEvent({
                reservationId: reservation.id,
                userId: reservation.userId,
                changeType,
                reservationStatus: change.reservationStatus,
                occurredAt,
            }),
        );
        await Promise.all(
            change.refunds.map((refund) =>
                publishEvent(
                    buildRefundRequestedEvent({
                        reservationId: reservation.id,
                        reservationRoomId: refund.reservationRoomId,
                        userId: reservation.userId,
                        amount: refund.amount,
                        occurredAt,
                    }),
                ),
            ),
        );
        await publishOverbookingAlert(
            change.unitId,
            reservation.id,
            change.limitReachedNights ?? [],
        );
    }

    async function findReservationUnitId(reservationId) {
        const reservation =
            await reservationRepository.findForChange(reservationId);
        return reservation?.rooms[0]?.room.unit.id ?? null;
    }

    async function applyChangeInTransaction(
        user,
        reservationId,
        input,
        now,
        { canAccess, recordAudit },
    ) {
        const changeType = resolveChangeType(input);
        const unitId =
            changeType === RESERVATION_CHANGE_TYPES.STAY
                ? await findReservationUnitId(reservationId)
                : null;
        return transactionRunner.run(async (client) => {
            if (unitId) {
                await overbookingService.lockUnit(unitId, client);
            }
            const target = await loadChangeTarget(
                user,
                reservationId,
                now,
                client,
                canAccess,
            );
            const before = recordAudit
                ? await reservationRepository.findAuditSnapshot(
                      reservationId,
                      client,
                  )
                : null;
            const change =
                changeType === RESERVATION_CHANGE_TYPES.STAY
                    ? await changeStay(user, target, input, now, client)
                    : await changeGuests(target, input.guests, now, client);
            if (recordAudit) {
                const after = await reservationRepository.findAuditSnapshot(
                    reservationId,
                    client,
                );
                await recordAudit(
                    {
                        beforeData: toAuditSnapshot(before),
                        afterData: toAuditSnapshot(after),
                    },
                    client,
                );
            }
            return { reservation: target.reservation, changeType, change };
        });
    }

    async function changeReservation(user, reservationId, input) {
        return completeChange(
            reservationId,
            await applyChangeInTransaction(
                user,
                reservationId,
                input,
                clock(),
                {
                    canAccess: isReservationOwner,
                },
            ),
        );
    }

    async function changeReservationAsAdmin(
        admin,
        reservationId,
        { reason, ...input },
        context,
    ) {
        assertAdmin(admin);
        const normalizedReason = normalizeAuditReason(reason);
        const recordAudit = ({ beforeData, afterData }, client) =>
            auditLogger.recordAdminAction(
                {
                    admin,
                    action: AUDIT_ACTIONS.UPDATE,
                    entityType: AUDIT_ENTITY_TYPES.RESERVATION,
                    entityId: reservationId,
                    beforeData,
                    afterData,
                    reason: normalizedReason,
                    context,
                },
                client,
            );
        return completeChange(
            reservationId,
            await applyChangeInTransaction(
                admin,
                reservationId,
                input,
                clock(),
                { canAccess: canAccessAnyReservation, recordAudit },
            ),
        );
    }

    async function completeChange(
        reservationId,
        { reservation, changeType, change },
    ) {
        if (changeType === RESERVATION_CHANGE_TYPES.STAY) {
            await availabilityCache.invalidateUnits([
                findReservationUnit(reservation).id,
            ]);
        }
        await refunds.dispatchRefunds(change.refundIds);
        await publishChangeEvents(reservation, changeType, change);
        const detail =
            await reservationRepository.findByIdWithHotel(reservationId);
        return {
            reservation: toReservationDetail(detail),
            change: { type: changeType, refunds: change.refunds },
        };
    }

    function resolveOutcomeInstant(reservation, outcome) {
        const unit = reservation.rooms[0].room.unit;
        return zonedDateTimeToDate(
            dateToCalendarDate(reservation[outcome.dateField]),
            dateToTimeOfDay(unit[outcome.timeField]),
            timeZone,
        );
    }

    function assertOutcomeApplicable(reservation, outcome, now) {
        assertReservationTransition(reservation.status, outcome.status);
        const activeRooms = reservation.rooms.filter(
            (room) => room.status !== RESERVATION_ROOM_STATUSES.CANCELLED,
        );
        if (activeRooms.length === 0) {
            throw createInvalidReservationStatusError();
        }
        for (const room of activeRooms) {
            assertReservationRoomTransition(room.status, outcome.roomStatus);
        }
        const startsAt = resolveOutcomeInstant(reservation, outcome);
        if (now.getTime() < startsAt.getTime()) {
            throw createInvalidReservationStatusError(outcome.tooEarlyMessage);
        }
    }

    async function applyStayOutcome(user, reservationId, outcome) {
        const now = clock();
        const unitId = await transactionRunner.run(async (client) => {
            await reservationRepository.lockForUpdate(reservationId, client);
            const reservation = await reservationRepository.findForStatusChange(
                reservationId,
                client,
            );
            const hotel = reservation?.rooms[0]?.room?.unit?.hotel;
            if (!hotel || !canManageHotel(user, hotel)) {
                throw createReservationNotFoundError();
            }
            assertOutcomeApplicable(reservation, outcome, now);
            await reservationRepository.updateRoomsStatus(
                reservation.id,
                RESERVATION_ROOM_STATUSES.CONFIRMED,
                outcome.roomStatus,
                client,
            );
            const isUpdated = await reservationRepository.updateStatusIfCurrent(
                reservation.id,
                reservation.status,
                outcome.status,
                client,
            );
            if (!isUpdated) {
                throw createInvalidReservationStatusError();
            }
            return findReservationUnit(reservation).id;
        });
        await availabilityCache.invalidateUnits([unitId]);
        const detail =
            await reservationRepository.findByIdWithHotel(reservationId);
        return { reservation: toReservationDetail(detail) };
    }

    function markNoShow(user, reservationId) {
        return applyStayOutcome(user, reservationId, STAY_OUTCOMES.NO_SHOW);
    }

    function completeReservation(user, reservationId) {
        return applyStayOutcome(user, reservationId, STAY_OUTCOMES.COMPLETED);
    }

    return Object.freeze({
        cancelReservationRoom,
        changeReservation,
        changeReservationAsAdmin,
        completeReservation,
        createReservation,
        getReservation,
        listCustomerReservations,
        listHotelReservations,
        markNoShow,
    });
}

export const reservationService = createReservationService({
    reservationEvents: reservationEventPublisher,
    refunds: refundService,
});
