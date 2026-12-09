import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "../constants/audit.js";
import { DEFAULT_PAGE_SIZE } from "../constants/pagination.js";
import { PROMOTION_TARGET_TYPES } from "../constants/promotion.js";
import { BUSINESS_TIME_ZONE } from "../constants/time-zone.js";
import {
    ConflictError,
    ERROR_CODES,
    NotFoundError,
    ValidationError,
} from "../lib/errors.js";
import { buildPageMeta, getSkipTake } from "../lib/pagination.js";
import { transactionRunner as defaultTransactionRunner } from "../lib/transaction.js";
import { auditLogger as defaultAuditLogger } from "../modules/audit/audit-logger.js";
import { canManageHotel } from "../modules/hotels/hotel-access.js";
import {
    canOperateHotel,
    createInvalidHotelStatusError,
} from "../modules/hotels/hotel-status-machine.js";
import {
    assertValidPromotionTerms,
    isPromotionExpired,
    resolvePromotionStatus,
} from "../modules/promotions/promotion-rules.js";
import { hotelRepository as defaultHotelRepository } from "../repositories/hotel-repository.js";
import { promotionRepository as defaultPromotionRepository } from "../repositories/promotion-repository.js";
import {
    calendarDateToDate,
    dateToCalendarDate,
    getCalendarDateInTimeZone,
} from "../utils/calendar-date.js";
import { formatDecimal } from "../utils/money.js";

const DATE_FIELDS = ["validFrom", "validUntil", "stayFrom", "stayUntil"];

const TARGET_NOT_FOUND = Object.freeze({
    [PROMOTION_TARGET_TYPES.HOTEL]: [
        ERROR_CODES.HOTEL_NOT_FOUND,
        "Hotel não encontrado.",
    ],
    [PROMOTION_TARGET_TYPES.UNIT]: [
        ERROR_CODES.UNIT_NOT_FOUND,
        "Unidade não encontrada.",
    ],
    [PROMOTION_TARGET_TYPES.ROOM_TYPE]: [
        ERROR_CODES.ROOM_TYPE_NOT_FOUND,
        "Tipo de acomodação não encontrado.",
    ],
    [PROMOTION_TARGET_TYPES.ROOM]: [
        ERROR_CODES.ROOM_NOT_FOUND,
        "Quarto não encontrado.",
    ],
});

function createTargetNotFoundError(type) {
    return new NotFoundError(...TARGET_NOT_FOUND[type]);
}

function createPromotionNotFoundError() {
    return new NotFoundError(
        ERROR_CODES.PROMOTION_NOT_FOUND,
        "Promoção não encontrada.",
    );
}

function createPromotionExpiredError() {
    return new ConflictError(
        ERROR_CODES.PROMOTION_EXPIRED,
        "A validade da promoção terminou. Altere as datas antes de ativar.",
    );
}

function createDifferentHotelError() {
    return new ValidationError(
        "Todos os alvos da promoção devem ser do mesmo hotel.",
    );
}

function toCalendarDates(promotion) {
    return Object.fromEntries(
        DATE_FIELDS.map((field) => [
            field,
            dateToCalendarDate(promotion[field]),
        ]),
    );
}

function toStoredDates(input) {
    return Object.fromEntries(
        DATE_FIELDS.filter((field) => input[field] !== undefined).map(
            (field) => [field, calendarDateToDate(input[field])],
        ),
    );
}

function toAuditSnapshot(promotion) {
    return {
        name: promotion.name,
        discountType: promotion.discountType,
        discountValue: formatDecimal(promotion.discountValue),
        ...toCalendarDates(promotion),
        minimumNights: promotion.minimumNights,
        minimumSubtotalAmount: formatDecimal(promotion.minimumSubtotalAmount),
        usageLimit: promotion.usageLimit,
        isActive: promotion.isActive,
        targets: promotion.targets.map(({ type, id }) => ({ type, id })),
    };
}

export function createPromotionService({
    promotionRepository = defaultPromotionRepository,
    hotelRepository = defaultHotelRepository,
    transactionRunner = defaultTransactionRunner,
    auditLogger = defaultAuditLogger,
    clock = () => new Date(),
    timeZone = BUSINESS_TIME_ZONE,
} = {}) {
    function getToday() {
        return getCalendarDateInTimeZone(clock(), timeZone);
    }

    function presentPromotion(promotion) {
        const dates = toCalendarDates(promotion);
        return {
            id: promotion.id,
            hotelId: promotion.targets[0].hotelId,
            name: promotion.name,
            discountType: promotion.discountType,
            discountValue: formatDecimal(promotion.discountValue),
            ...dates,
            minimumNights: promotion.minimumNights,
            minimumSubtotalAmount: formatDecimal(
                promotion.minimumSubtotalAmount,
            ),
            usageLimit: promotion.usageLimit,
            usageCount: promotion.usageCount,
            isActive: promotion.isActive,
            status: resolvePromotionStatus(
                { ...dates, isActive: promotion.isActive },
                getToday(),
            ),
            targets: promotion.targets.map(({ type, id, name }) => ({
                type,
                id,
                name,
            })),
            createdAt: promotion.createdAt,
            updatedAt: promotion.updatedAt,
        };
    }

    function assertNotEnded(validUntil) {
        if (isPromotionExpired({ validUntil }, getToday())) {
            throw new ValidationError(
                "O fim da validade não pode ser anterior a hoje.",
            );
        }
    }

    function assertHotelOperable(hotel) {
        if (!canOperateHotel(hotel.status)) {
            throw createInvalidHotelStatusError();
        }
    }

    async function findManagedHotel(manager, hotelId, client) {
        const hotel = await hotelRepository.findById(hotelId, client);
        return hotel && canManageHotel(manager, hotel) ? hotel : null;
    }

    async function resolveTargetsHotelId(manager, targets, client) {
        const found = await promotionRepository.findTargets(targets, client);
        const managedHotelIds = new Set();
        for (const hotelId of new Set(found.map((item) => item.hotelId))) {
            if (await findManagedHotel(manager, hotelId, client)) {
                managedHotelIds.add(hotelId);
            }
        }
        for (const { type, id } of targets) {
            const target = found.find(
                (item) => item.type === type && item.id === id,
            );
            if (!target || !managedHotelIds.has(target.hotelId)) {
                throw createTargetNotFoundError(type);
            }
        }
        if (managedHotelIds.size > 1) {
            throw createDifferentHotelError();
        }
        return found[0].hotelId;
    }

    async function loadManagedPromotion(manager, promotionId, client) {
        const promotion = await promotionRepository.findById(
            promotionId,
            client,
        );
        const hotel =
            promotion &&
            (await findManagedHotel(
                manager,
                promotion.targets[0].hotelId,
                client,
            ));
        if (!hotel) {
            throw createPromotionNotFoundError();
        }
        return { promotion, hotel };
    }

    async function runOnLockedPromotion(manager, promotionId, work) {
        const { hotel } = await loadManagedPromotion(manager, promotionId);
        const updated = await transactionRunner.run(async (client) => {
            await hotelRepository.lockForUpdate(hotel.id, client);
            const current = await loadManagedPromotion(
                manager,
                promotionId,
                client,
            );
            return work(current, client);
        });
        return presentPromotion(updated);
    }

    function recordAudit({ manager, action, before, after, context }, client) {
        return auditLogger.recordManagerAction(
            {
                manager,
                action,
                entityType: AUDIT_ENTITY_TYPES.PROMOTION,
                entityId: after.id,
                beforeData: before && toAuditSnapshot(before),
                afterData: toAuditSnapshot(after),
                context,
            },
            client,
        );
    }

    async function listPromotions(
        manager,
        { hotelId, page = 1, pageSize = DEFAULT_PAGE_SIZE } = {},
    ) {
        if (hotelId && !(await findManagedHotel(manager, hotelId))) {
            throw createTargetNotFoundError(PROMOTION_TARGET_TYPES.HOTEL);
        }
        const scope = { userId: manager.id, hotelId };
        const [promotions, total] = await Promise.all([
            promotionRepository.listManaged(
                scope,
                getSkipTake({ page, pageSize }),
            ),
            promotionRepository.countManaged(scope),
        ]);
        return {
            items: promotions.map(presentPromotion),
            ...buildPageMeta({ page, pageSize, total }),
        };
    }

    async function createPromotion(manager, input, context) {
        assertValidPromotionTerms(input);
        assertNotEnded(input.validUntil);
        const hotelId = await resolveTargetsHotelId(manager, input.targets);

        const created = await transactionRunner.run(async (client) => {
            await hotelRepository.lockForUpdate(hotelId, client);
            const hotel = await findManagedHotel(manager, hotelId, client);
            if (!hotel) {
                throw createTargetNotFoundError(input.targets[0].type);
            }
            assertHotelOperable(hotel);
            const promotion = await promotionRepository.create(
                {
                    ...input,
                    ...toStoredDates(input),
                    createdByUserId: manager.id,
                },
                client,
            );
            await recordAudit(
                {
                    manager,
                    action: AUDIT_ACTIONS.CREATE,
                    after: promotion,
                    context,
                },
                client,
            );
            return promotion;
        });
        return presentPromotion(created);
    }

    function assertValidChanges(promotion, changes) {
        assertValidPromotionTerms({
            discountType: changes.discountType ?? promotion.discountType,
            discountValue: changes.discountValue ?? promotion.discountValue,
            ...Object.fromEntries(
                Object.entries(toCalendarDates(promotion)).map(
                    ([field, value]) => [field, changes[field] ?? value],
                ),
            ),
        });
        if (changes.validUntil !== undefined) {
            assertNotEnded(changes.validUntil);
        }
        if (changes.usageLimit && changes.usageLimit < promotion.usageCount) {
            throw new ValidationError(
                `O limite de usos não pode ser menor que os ${promotion.usageCount} usos já feitos.`,
            );
        }
    }

    function updatePromotion(manager, promotionId, changes, context) {
        return runOnLockedPromotion(
            manager,
            promotionId,
            async ({ promotion, hotel }, client) => {
                assertHotelOperable(hotel);
                assertValidChanges(promotion, changes);
                if (changes.targets) {
                    const hotelId = await resolveTargetsHotelId(
                        manager,
                        changes.targets,
                        client,
                    );
                    if (hotelId !== hotel.id) {
                        throw createDifferentHotelError();
                    }
                }
                const updated = await promotionRepository.update(
                    promotionId,
                    { ...changes, ...toStoredDates(changes) },
                    client,
                );
                await recordAudit(
                    {
                        manager,
                        action: AUDIT_ACTIONS.UPDATE,
                        before: promotion,
                        after: updated,
                        context,
                    },
                    client,
                );
                return updated;
            },
        );
    }

    async function changeActive(
        { manager, promotion, isActive, action, context },
        client,
    ) {
        if (promotion.isActive === isActive) {
            return promotion;
        }
        const updated = await promotionRepository.update(
            promotion.id,
            { isActive },
            client,
        );
        await recordAudit(
            { manager, action, before: promotion, after: updated, context },
            client,
        );
        return updated;
    }

    function activatePromotion(manager, promotionId, context) {
        return runOnLockedPromotion(
            manager,
            promotionId,
            ({ promotion, hotel }, client) => {
                assertHotelOperable(hotel);
                if (
                    isPromotionExpired(toCalendarDates(promotion), getToday())
                ) {
                    throw createPromotionExpiredError();
                }
                return changeActive(
                    {
                        manager,
                        promotion,
                        isActive: true,
                        action: AUDIT_ACTIONS.REACTIVATE,
                        context,
                    },
                    client,
                );
            },
        );
    }

    function deactivatePromotion(manager, promotionId, context) {
        return runOnLockedPromotion(
            manager,
            promotionId,
            ({ promotion }, client) =>
                changeActive(
                    {
                        manager,
                        promotion,
                        isActive: false,
                        action: AUDIT_ACTIONS.DEACTIVATE,
                        context,
                    },
                    client,
                ),
        );
    }

    return Object.freeze({
        listPromotions,
        createPromotion,
        updatePromotion,
        activatePromotion,
        deactivatePromotion,
    });
}

export const promotionService = createPromotionService();
