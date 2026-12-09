import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    AUDIT_ACTIONS,
    AUDIT_ENTITY_TYPES,
} from "../../src/constants/audit.js";
import { BUSINESS_TIME_ZONE } from "../../src/constants/time-zone.js";
import { HOTEL_STATUSES } from "../../src/constants/hotel-statuses.js";
import { USER_ROLES } from "../../src/constants/user-roles.js";
import { ERROR_CODES } from "../../src/lib/errors.js";
import { getPrisma } from "../../src/lib/prisma.js";
import { createAuditLogger } from "../../src/modules/audit/audit-logger.js";
import { RESERVATION_EVENT_TYPES } from "../../src/modules/reservations/reservation-events.js";
import { reservationRepository } from "../../src/repositories/reservation-repository.js";
import { createRefundService } from "../../src/services/refund-service.js";
import { reservationHoldService } from "../../src/services/reservation-hold-service.js";
import {
    createReservationService,
    reservationService,
} from "../../src/services/reservation-service.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
    zonedDateTimeToDate,
} from "../../src/utils/calendar-date.js";
import { dateToTimeOfDay } from "../../src/utils/time-of-day.js";
import { createFakeClock } from "../helpers/factories/index.js";
import { buildGuest } from "../helpers/factories/guest-factory.js";
import { resetDatabase, seedBaseData } from "./helpers/database.js";
import {
    createAdmin,
    createHotelWithUnit,
    createManager,
    createRoom,
    createRoomType,
    createUser,
} from "./helpers/fixtures.js";
import { flushRedis } from "./helpers/redis.js";

const UNIT_CHECK_IN_TIME = "14:00";
const CANCELLATION_REASON = "Mudança de planos";
const ADMIN_REQUEST_CONTEXT = Object.freeze({
    requestId: "integration-request-1",
    ipAddress: "203.0.113.10",
    userAgent: "vitest-integration",
});

function addDays(calendarDate, days) {
    const date = calendarDateToDate(calendarDate);
    date.setUTCDate(date.getUTCDate() + days);
    return dateToCalendarDate(date);
}

describe("reservation cancellation and change matrix against MySQL", () => {
    let customer;
    let owner;
    let unit;
    let standardRoom;
    let suiteRoom;
    let stay;
    let clock;
    let events;

    function buildService(overrides = {}) {
        return createReservationService({
            clock: clock.now,
            timeZone: BUSINESS_TIME_ZONE,
            reservationEvents: {
                async publish(event) {
                    events.push(event);
                },
            },
            ...overrides,
        });
    }

    function setNoticeBeforeCheckIn({ hours, minutes = 0 }) {
        const checkIn = zonedDateTimeToDate(
            stay.checkIn,
            UNIT_CHECK_IN_TIME,
            BUSINESS_TIME_ZONE,
        );
        clock.set(checkIn.getTime() - (hours * 60 + minutes) * 60 * 1000);
    }

    async function createConfirmedReservation(roomIds) {
        const hold = await reservationHoldService.createHold(customer, {
            roomIds,
            ...stay,
        });
        const { reservation } = await reservationService.createReservation(
            customer,
            {
                holdId: hold.holdId,
                guests: roomIds.map((roomId) => buildGuest({ roomId })),
            },
        );
        await getPrisma().reservationRoom.updateMany({
            where: { reservationId: reservation.id },
            data: { status: "CONFIRMED" },
        });
        await getPrisma().reservation.update({
            where: { id: reservation.id },
            data: { status: "CONFIRMED", holdExpiresAt: null },
        });
        return reservation;
    }

    function cancelRoom(service, user, reservation, reservationRoomId) {
        return service.cancelReservationRoom(user, reservation.id, {
            reservationRoomId,
            reason: CANCELLATION_REASON,
        });
    }

    function readStored(reservationId) {
        return getPrisma().reservation.findUnique({
            where: { id: reservationId },
            include: { rooms: { orderBy: { createdAt: "asc" } } },
        });
    }

    function listRefundEvents() {
        return events.filter(
            ({ type }) => type === RESERVATION_EVENT_TYPES.REFUND_REQUESTED,
        );
    }

    beforeEach(async () => {
        await resetDatabase();
        await seedBaseData();
        await flushRedis();
        owner = await createManager();
        customer = await createUser({ role: USER_ROLES.CUSTOMER });
        const created = await createHotelWithUnit(owner);
        unit = created.unit;
        const standard = await createRoomType(owner, created.hotel.id, {
            name: "Standard",
            maxGuests: 2,
        });
        const suite = await createRoomType(owner, created.hotel.id, {
            name: "Suíte",
            maxGuests: 4,
        });
        standardRoom = await createRoom(owner, unit.id, standard.id, {
            number: "101",
        });
        suiteRoom = await createRoom(owner, unit.id, suite.id, {
            number: "201",
        });
        await getPrisma().hotel.update({
            where: { id: created.hotel.id },
            data: { status: HOTEL_STATUSES.PUBLISHED },
        });
        const today = getCalendarDateInTimeZone(new Date(), BUSINESS_TIME_ZONE);
        stay = { checkIn: addDays(today, 10), checkOut: addDays(today, 12) };
        clock = createFakeClock();
        events = [];
    });

    it("uses the unit check-in time in America/Sao_Paulo", async () => {
        const stored = await getPrisma().hotelUnit.findUnique({
            where: { id: unit.id },
        });

        expect(dateToTimeOfDay(stored.checkInTime)).toBe(UNIT_CHECK_IN_TIME);
    });

    it.each([
        ["24 h 01 min", { hours: 24, minutes: 1 }],
        ["24 h 00 min", { hours: 24 }],
    ])(
        "refunds the room total when the customer cancels with %s of notice (RN039, RN112)",
        async (_label, notice) => {
            const reservation = await createConfirmedReservation([
                standardRoom.id,
            ]);
            const [room] = reservation.rooms;
            setNoticeBeforeCheckIn(notice);

            const { cancellation } = await cancelRoom(
                buildService(),
                customer,
                reservation,
                room.id,
            );

            expect(cancellation).toMatchObject({
                isRefundable: true,
                refundAmount: room.totalPrice,
            });
            expect(listRefundEvents()).toEqual([
                expect.objectContaining({
                    reservationRoomId: room.id,
                    amount: room.totalPrice,
                }),
            ]);
        },
    );

    it("cancels without refund when the customer has 23 h 59 min of notice (RN077)", async () => {
        const reservation = await createConfirmedReservation([standardRoom.id]);
        const [room] = reservation.rooms;
        setNoticeBeforeCheckIn({ hours: 23, minutes: 59 });

        const result = await cancelRoom(
            buildService(),
            customer,
            reservation,
            room.id,
        );

        expect(result.reservation.status).toBe("CANCELLED");
        expect(result.cancellation).toMatchObject({
            isRefundable: false,
            refundAmount: "0.00",
        });
        expect(listRefundEvents()).toEqual([]);
    });

    it("lets the manager cancel with exactly 48 h 00 min of notice and refunds (RN040)", async () => {
        const reservation = await createConfirmedReservation([standardRoom.id]);
        const [room] = reservation.rooms;
        setNoticeBeforeCheckIn({ hours: 48 });

        const { cancellation } = await cancelRoom(
            buildService(),
            owner,
            reservation,
            room.id,
        );

        expect(cancellation).toMatchObject({
            isRefundable: true,
            refundAmount: room.totalPrice,
        });
    });

    it("stores one requested refund on the paid payment and queues it once (RF092)", async () => {
        const reservation = await createConfirmedReservation([standardRoom.id]);
        const [room] = reservation.rooms;
        const payment = await getPrisma().payment.create({
            data: {
                reservationId: reservation.id,
                method: "CREDIT_CARD",
                status: "PAID",
                amount: reservation.totals.totalAmount,
                stripePaymentIntentId: "pi_integration",
            },
        });
        const jobPublisher = { publish: vi.fn(async () => {}) };
        const service = buildService({
            refunds: createRefundService({ jobPublisher }),
        });
        setNoticeBeforeCheckIn({ hours: 72 });

        await cancelRoom(service, customer, reservation, room.id);
        await cancelRoom(service, customer, reservation, room.id);

        const refunds = await getPrisma().refund.findMany({
            where: { reservationRoomId: room.id },
        });
        expect(refunds).toHaveLength(1);
        expect(refunds[0]).toMatchObject({
            paymentId: payment.id,
            status: "REQUESTED",
            stripeRefundId: null,
        });
        expect(refunds[0].amount.toFixed(2)).toBe(room.totalPrice);
        expect(jobPublisher.publish).toHaveBeenCalledTimes(1);
        expect(jobPublisher.publish).toHaveBeenCalledWith(
            "refund.process",
            { refundId: refunds[0].id },
            { jobId: refunds[0].id },
        );
    });

    it("refunds room by room up to the paid amount and refuses the excess with 409 (RF093)", async () => {
        const reservation = await createConfirmedReservation([
            standardRoom.id,
            suiteRoom.id,
        ]);
        const [firstRoom, secondRoom] = reservation.rooms;
        const payment = await getPrisma().payment.create({
            data: {
                reservationId: reservation.id,
                method: "CREDIT_CARD",
                status: "PAID",
                amount: firstRoom.totalPrice,
                stripePaymentIntentId: "pi_integration_partial",
            },
        });
        const service = buildService({
            refunds: createRefundService({
                jobPublisher: { publish: vi.fn(async () => {}) },
            }),
        });
        setNoticeBeforeCheckIn({ hours: 72 });

        await cancelRoom(service, customer, reservation, firstRoom.id);
        await expect(
            cancelRoom(service, customer, reservation, secondRoom.id),
        ).rejects.toMatchObject({ code: ERROR_CODES.REFUND_FAILED });

        const refunds = await getPrisma().refund.findMany({
            where: { paymentId: payment.id },
        });
        expect(
            refunds.map(({ reservationRoomId }) => reservationRoomId),
        ).toEqual([firstRoom.id]);
        expect(refunds[0].amount.toFixed(2)).toBe(firstRoom.totalPrice);
        const stored = await readStored(reservation.id);
        expect(stored.status).toBe("PARTIALLY_CANCELLED");
        expect(stored.rooms.find(({ id }) => id === secondRoom.id).status).toBe(
            "CONFIRMED",
        );
    });

    it("refuses the manager cancellation with 47 h 59 min of notice and keeps the room (RN040)", async () => {
        const reservation = await createConfirmedReservation([standardRoom.id]);
        setNoticeBeforeCheckIn({ hours: 47, minutes: 59 });

        await expect(
            cancelRoom(
                buildService(),
                owner,
                reservation,
                reservation.rooms[0].id,
            ),
        ).rejects.toMatchObject({
            code: ERROR_CODES.RESERVATION_CANNOT_BE_CANCELLED,
        });
        const stored = await readStored(reservation.id);
        expect(stored.status).toBe("CONFIRMED");
        expect(stored.rooms.map(({ status }) => status)).toEqual(["CONFIRMED"]);
        expect(events).toEqual([]);
    });

    it("cancels one room at a time and then the whole reservation (RN044)", async () => {
        const reservation = await createConfirmedReservation([
            standardRoom.id,
            suiteRoom.id,
        ]);
        const [firstRoom, secondRoom] = reservation.rooms;
        setNoticeBeforeCheckIn({ hours: 72 });
        const service = buildService();

        const partial = await cancelRoom(
            service,
            customer,
            reservation,
            firstRoom.id,
        );
        const afterPartial = await readStored(reservation.id);
        const total = await cancelRoom(
            service,
            customer,
            reservation,
            secondRoom.id,
        );

        expect(partial.reservation.status).toBe("PARTIALLY_CANCELLED");
        expect(partial.cancellation.refundAmount).toBe(firstRoom.totalPrice);
        expect(
            afterPartial.rooms.find(({ id }) => id === secondRoom.id).status,
        ).toBe("CONFIRMED");
        expect(total.reservation.status).toBe("CANCELLED");
        expect(total.cancellation.refundAmount).toBe(secondRoom.totalPrice);
        expect(
            listRefundEvents().map(
                ({ reservationRoomId }) => reservationRoomId,
            ),
        ).toEqual([firstRoom.id, secondRoom.id]);
    });

    it("rolls back the room cancellation when the transaction fails after it", async () => {
        const reservation = await createConfirmedReservation([standardRoom.id]);
        setNoticeBeforeCheckIn({ hours: 72 });
        const service = buildService({
            reservationRepository: {
                ...reservationRepository,
                async updateStatus() {
                    throw new Error("status write failed");
                },
            },
        });

        await expect(
            cancelRoom(service, customer, reservation, reservation.rooms[0].id),
        ).rejects.toThrow("status write failed");
        const stored = await readStored(reservation.id);
        expect(stored.status).toBe("CONFIRMED");
        expect(stored.rooms[0]).toMatchObject({
            status: "CONFIRMED",
            cancelledAt: null,
            cancellationReason: null,
        });
        expect(events).toEqual([]);
    });

    it.each([
        ["24 h 01 min", { hours: 24, minutes: 1 }],
        ["24 h 00 min", { hours: 24 }],
    ])(
        "changes the guests with %s of notice (RN042)",
        async (_label, notice) => {
            const reservation = await createConfirmedReservation([
                standardRoom.id,
            ]);
            setNoticeBeforeCheckIn(notice);

            const { change } = await buildService().changeReservation(
                customer,
                reservation.id,
                { guests: [buildGuest({ roomId: standardRoom.id })] },
            );

            expect(change.type).toBe("GUESTS");
        },
    );

    it.each([
        [
            "guests",
            () => ({ guests: [buildGuest({ roomId: standardRoom.id })] }),
        ],
        [
            "stay",
            () => ({
                ...stay,
                roomIds: [suiteRoom.id],
                guests: [buildGuest({ roomId: suiteRoom.id })],
            }),
        ],
    ])(
        "refuses a %s change with 23 h 59 min of notice and keeps the reservation (RN041, RN042)",
        async (_label, buildInput) => {
            const reservation = await createConfirmedReservation([
                standardRoom.id,
            ]);
            setNoticeBeforeCheckIn({ hours: 23, minutes: 59 });

            await expect(
                buildService().changeReservation(
                    customer,
                    reservation.id,
                    buildInput(),
                ),
            ).rejects.toMatchObject({
                code: ERROR_CODES.RESERVATION_CANNOT_BE_CHANGED,
            });
            const stored = await readStored(reservation.id);
            expect(stored.status).toBe("CONFIRMED");
            expect(stored.rooms).toHaveLength(1);
        },
    );

    it("changes the stay with exactly 24 h 00 min of notice, refunding the previous room total (RN041, RN043, RN112)", async () => {
        const reservation = await createConfirmedReservation([standardRoom.id]);
        const [previousRoom] = reservation.rooms;
        setNoticeBeforeCheckIn({ hours: 24 });

        const { reservation: changed, change } =
            await buildService().changeReservation(customer, reservation.id, {
                ...stay,
                roomIds: [suiteRoom.id],
                guests: [buildGuest({ roomId: suiteRoom.id })],
            });

        expect(changed.status).toBe("PENDING_PAYMENT");
        expect(change.refunds).toEqual([
            {
                reservationRoomId: previousRoom.id,
                amount: previousRoom.totalPrice,
            },
        ]);
        expect(listRefundEvents()).toEqual([
            expect.objectContaining({
                reservationRoomId: previousRoom.id,
                amount: previousRoom.totalPrice,
            }),
        ]);
    });

    it("refuses a stay change that conflicts with another reservation and keeps the original (RN037)", async () => {
        const reservation = await createConfirmedReservation([standardRoom.id]);
        const other = await createUser({ role: USER_ROLES.CUSTOMER });
        const otherHold = await reservationHoldService.createHold(other, {
            roomIds: [suiteRoom.id],
            ...stay,
        });
        await reservationService.createReservation(other, {
            holdId: otherHold.holdId,
            guests: [buildGuest({ roomId: suiteRoom.id })],
        });
        setNoticeBeforeCheckIn({ hours: 72 });

        await expect(
            buildService().changeReservation(customer, reservation.id, {
                ...stay,
                roomIds: [suiteRoom.id],
                guests: [buildGuest({ roomId: suiteRoom.id })],
            }),
        ).rejects.toMatchObject({ code: ERROR_CODES.ROOM_NOT_AVAILABLE });
        const stored = await readStored(reservation.id);
        expect(stored.status).toBe("CONFIRMED");
        expect(stored.rooms.map(({ status }) => status)).toEqual(["CONFIRMED"]);
        expect(events).toEqual([]);
    });

    it("rolls back the cancelled previous rooms when the stay change fails after cancelling them", async () => {
        const reservation = await createConfirmedReservation([standardRoom.id]);
        setNoticeBeforeCheckIn({ hours: 72 });
        const service = buildService({
            reservationRepository: {
                ...reservationRepository,
                async applyStayChange() {
                    throw new Error("stay write failed");
                },
            },
        });

        await expect(
            service.changeReservation(customer, reservation.id, {
                checkIn: stay.checkIn,
                checkOut: addDays(stay.checkOut, 1),
                roomIds: [standardRoom.id],
                guests: [buildGuest({ roomId: standardRoom.id })],
            }),
        ).rejects.toThrow("stay write failed");
        const stored = await readStored(reservation.id);
        expect(dateToCalendarDate(stored.checkOut)).toBe(stay.checkOut);
        expect(stored.status).toBe("CONFIRMED");
        expect(stored.rooms).toHaveLength(1);
        expect(stored.rooms[0]).toMatchObject({
            status: "CONFIRMED",
            cancelledAt: null,
        });
        expect(events).toEqual([]);
    });

    it("lets an administrator change a stay with an audit row holding before and after (RF107, RN108)", async () => {
        const admin = await createAdmin();
        const reservation = await createConfirmedReservation([standardRoom.id]);
        setNoticeBeforeCheckIn({ hours: 72 });

        const { reservation: changed } =
            await buildService().changeReservationAsAdmin(
                admin,
                reservation.id,
                {
                    ...stay,
                    roomIds: [suiteRoom.id],
                    guests: [buildGuest({ roomId: suiteRoom.id })],
                    reason: "Pedido do cliente ao suporte.",
                },
                ADMIN_REQUEST_CONTEXT,
            );

        expect(changed.status).toBe("PENDING_PAYMENT");
        const rows = await getPrisma().auditLog.findMany({
            where: {
                entityType: AUDIT_ENTITY_TYPES.RESERVATION,
                entityId: reservation.id,
            },
        });
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            userId: admin.id,
            action: AUDIT_ACTIONS.UPDATE,
            reason: "Pedido do cliente ao suporte.",
            requestId: ADMIN_REQUEST_CONTEXT.requestId,
            beforeData: expect.objectContaining({
                status: "CONFIRMED",
                roomIds: [standardRoom.id],
                guestCount: 1,
            }),
            afterData: expect.objectContaining({
                status: "PENDING_PAYMENT",
                checkIn: stay.checkIn,
                checkOut: stay.checkOut,
                roomIds: [suiteRoom.id],
                guestCount: 1,
            }),
        });
    });

    it("rolls back the administrator change when the audit insert fails (RN070)", async () => {
        const admin = await createAdmin();
        const reservation = await createConfirmedReservation([standardRoom.id]);
        setNoticeBeforeCheckIn({ hours: 72 });
        const service = buildService({
            auditLogger: createAuditLogger({
                auditLogRepository: {
                    create: () =>
                        Promise.reject(new Error("audit insert failed")),
                },
            }),
        });

        await expect(
            service.changeReservationAsAdmin(
                admin,
                reservation.id,
                {
                    ...stay,
                    roomIds: [suiteRoom.id],
                    guests: [buildGuest({ roomId: suiteRoom.id })],
                    reason: "Motivo.",
                },
                ADMIN_REQUEST_CONTEXT,
            ),
        ).rejects.toThrow("audit insert failed");
        const stored = await readStored(reservation.id);
        expect(stored.status).toBe("CONFIRMED");
        expect(stored.rooms).toEqual([
            expect.objectContaining({
                roomId: standardRoom.id,
                status: "CONFIRMED",
            }),
        ]);
        expect(events).toEqual([]);
    });
});
