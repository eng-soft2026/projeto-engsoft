import { RESERVATION } from "../constants/reservation.js";
import { RESERVATION_STATUSES } from "../constants/reservation-statuses.js";
import { logger as defaultLogger, serializeError } from "../lib/logger.js";
import {
    appMetrics as defaultMetrics,
    HOLD_METRIC_EVENTS,
} from "../lib/metrics.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import { availabilityCache as defaultAvailabilityCache } from "../modules/availability/availability-cache.js";
import {
    EXPIRATION_CANCELLATION_REASON,
    isPaymentOverdue,
} from "../modules/reservations/expiration-rules.js";
import { reservationRepository as defaultReservationRepository } from "../repositories/reservation-repository.js";
import { paymentService as defaultPaymentService } from "./payment-service.js";

export function createReservationExpirationService({
    reservationRepository = defaultReservationRepository,
    transactionRunner = defaultTransactionRunner,
    availabilityCache = defaultAvailabilityCache,
    paymentService = defaultPaymentService,
    clock = () => new Date(),
    batchSize = RESERVATION.expirationBatchSize,
    logger = defaultLogger,
    metrics = defaultMetrics,
} = {}) {
    function cancelIfOverdue(reservationId) {
        return transactionRunner.run(async (client) => {
            await reservationRepository.lockForUpdate(reservationId, client);
            const reservation = await reservationRepository.findForExpiration(
                reservationId,
                client,
            );
            const now = clock();
            if (!reservation || !isPaymentOverdue(reservation, now)) {
                return null;
            }
            const isCancelled =
                await reservationRepository.updateStatusIfCurrent(
                    reservationId,
                    reservation.status,
                    RESERVATION_STATUSES.CANCELLED,
                    client,
                );
            if (!isCancelled) {
                return null;
            }
            await reservationRepository.cancelPendingRooms(
                {
                    reservationId,
                    cancelledAt: now,
                    reason: EXPIRATION_CANCELLATION_REASON,
                },
                client,
            );
            return reservation;
        });
    }

    async function expireReservation(reservationId) {
        const reservation = await cancelIfOverdue(reservationId);
        if (!reservation) {
            return false;
        }
        await availabilityCache.invalidateUnits(
            reservation.rooms.map(({ room }) => room.unitId),
        );
        return true;
    }

    async function cancelPayments(reservationIds) {
        for (const reservationId of reservationIds) {
            try {
                await paymentService.cancelOpenPayments(reservationId);
            } catch (error) {
                logger.warn("Payments of an expired reservation kept open", {
                    reservationId,
                    error: serializeError(error),
                });
            }
        }
    }

    return Object.freeze({
        async hasOverdueReservations() {
            const [overdueId] = await reservationRepository.listOverdueIds(
                clock(),
                1,
            );
            return overdueId !== undefined;
        },

        async expireOverdueReservations() {
            const reservationIds = await reservationRepository.listOverdueIds(
                clock(),
                batchSize,
            );
            const expiredIds = [];
            let failedCount = 0;
            for (const reservationId of reservationIds) {
                try {
                    if (await expireReservation(reservationId)) {
                        expiredIds.push(reservationId);
                    }
                } catch (error) {
                    failedCount += 1;
                    logger.error("Reservation expiration failed", {
                        reservationId,
                        error: serializeError(error),
                    });
                }
            }
            const expiredCount = expiredIds.length;
            metrics.recordHolds(HOLD_METRIC_EVENTS.EXPIRED, expiredCount);
            await cancelPayments(expiredIds);
            logger.info("Overdue reservations expired", {
                expiredCount,
                failedCount,
            });
            if (failedCount > 0) {
                throw new Error(
                    `${failedCount} of ${reservationIds.length} reservations could not be expired`,
                );
            }
            return { expiredCount };
        },
    });
}

export const reservationExpirationService =
    createReservationExpirationService();
