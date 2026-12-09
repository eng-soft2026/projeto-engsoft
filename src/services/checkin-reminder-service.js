import { EMAIL_TEMPLATES } from "../constants/email.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import {
    buildCheckInReminderIds,
    CHECKIN_REMINDER_NOTIFICATION_TYPE,
    isCheckInReminderDue,
    resolveCheckInInstant,
    resolveReminderCheckInRange,
} from "../modules/reservations/checkin-reminder-rules.js";
import { emailQueue as defaultEmailQueue } from "../modules/notifications/email-queue.js";
import { notificationRepository as defaultNotificationRepository } from "../repositories/notification-repository.js";
import { reservationRepository as defaultReservationRepository } from "../repositories/reservation-repository.js";
import {
    dateToCalendarDate,
    formatCalendarDate,
} from "../utils/calendar-date.js";
import { toDecimalString } from "../utils/money.js";
import { dateToTimeOfDay } from "../utils/time-of-day.js";

export const MISSING_ADDRESS_TEXT = "Consulte o endereço na página da reserva.";

function formatAddress(address) {
    if (!address) {
        return MISSING_ADDRESS_TEXT;
    }
    const complement = address.complement ? ` (${address.complement})` : "";
    return `${address.street}, ${address.number}${complement} - ${address.neighborhood}, ${address.city}/${address.state}`;
}

function buildReminder(reservation, unit) {
    const checkIn = dateToCalendarDate(reservation.checkIn);
    const checkInTime = dateToTimeOfDay(unit.checkInTime);
    const hotelName = unit.hotel.name;
    const { notificationId, emailJobId } = buildCheckInReminderIds(
        reservation.id,
    );
    return {
        notification: {
            id: notificationId,
            userId: reservation.userId,
            type: CHECKIN_REMINDER_NOTIFICATION_TYPE,
            title: "Seu check-in está chegando",
            message: `Sua hospedagem no ${hotelName} começa em ${formatCalendarDate(checkIn)}, com check-in a partir de ${checkInTime}.`,
            metadata: {
                reservationId: reservation.id,
                reservationCode: reservation.code,
                checkIn,
            },
        },
        email: {
            userId: reservation.userId,
            template: EMAIL_TEMPLATES.CHECKIN_REMINDER,
            data: {
                reservation: {
                    id: reservation.id,
                    code: reservation.code,
                    hotelName,
                    checkIn,
                    checkOut: dateToCalendarDate(reservation.checkOut),
                    totalPrice: toDecimalString(reservation.totalAmount),
                },
                checkInTime,
                address: formatAddress(unit.address),
            },
            notificationId,
        },
        emailJobId,
    };
}

export function createCheckInReminderService({
    reservationRepository = defaultReservationRepository,
    notificationRepository = defaultNotificationRepository,
    emailQueue = defaultEmailQueue,
    clock = () => new Date(),
    timeZone = BUSINESS_TIME_ZONE,
    logger = defaultLogger,
} = {}) {
    function isDue(reservation, now) {
        const [reservationRoom] = reservation.rooms;
        if (!reservationRoom) {
            return false;
        }
        const instant = resolveCheckInInstant(
            reservation.checkIn,
            reservationRoom.room.unit.checkInTime,
            timeZone,
        );
        return isCheckInReminderDue(instant, now);
    }

    async function listPendingReminders() {
        const now = clock();
        const candidates = await reservationRepository.listForCheckInReminder(
            resolveReminderCheckInRange(now, timeZone),
        );
        const reminders = candidates
            .filter((reservation) => isDue(reservation, now))
            .map((reservation) =>
                buildReminder(reservation, reservation.rooms[0].room.unit),
            );
        if (reminders.length === 0) {
            return [];
        }
        const sentIds = new Set(
            await notificationRepository.listExistingIds(
                reminders.map(({ notification }) => notification.id),
            ),
        );
        return reminders.filter(
            ({ notification }) => !sentIds.has(notification.id),
        );
    }

    async function sendReminder({ notification, email, emailJobId }) {
        await notificationRepository.createManyIfAbsent([notification]);
        await emailQueue.enqueue(email, { jobId: emailJobId });
    }

    return Object.freeze({
        async hasPendingReminders() {
            const reminders = await listPendingReminders();
            return reminders.length > 0;
        },

        async sendDueReminders() {
            const reminders = await listPendingReminders();
            let sentCount = 0;
            let failedCount = 0;
            for (const reminder of reminders) {
                try {
                    await sendReminder(reminder);
                    sentCount += 1;
                } catch (error) {
                    failedCount += 1;
                    logger.error("Check-in reminder not sent", {
                        reservationId:
                            reminder.notification.metadata.reservationId,
                        error: serializeError(error),
                    });
                }
            }
            logger.info("Check-in reminders sent", { sentCount, failedCount });
            if (failedCount > 0) {
                throw new Error(
                    `${failedCount} of ${reminders.length} check-in reminders could not be sent`,
                );
            }
            return { sentCount };
        },
    });
}

export const checkInReminderService = createCheckInReminderService();
