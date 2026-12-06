import { SYSTEM_SETTING_KEYS } from "../constants/system-settings.js";
import { ConflictError, ERROR_CODES, NotFoundError } from "../lib/errors.js";
import { evaluateStayCapacity } from "../modules/reservations/overbooking-rules.js";
import {
    resolveEffectiveOverbookingPercent,
    resolveMaxOverbookingPercent,
} from "../modules/units/overbooking-limit.js";
import { overbookingRepository as defaultOverbookingRepository } from "../repositories/overbooking-repository.js";
import { systemSettingRepository as defaultSystemSettingRepository } from "../repositories/system-setting-repository.js";

function createUnitNotFoundError() {
    return new NotFoundError(ERROR_CODES.UNIT_NOT_FOUND, "Unit not found.");
}

export function createOverbookingService({
    overbookingRepository = defaultOverbookingRepository,
    systemSettingRepository = defaultSystemSettingRepository,
    clock = () => new Date(),
} = {}) {
    async function lockUnit(unitId, client) {
        const isLocked = await overbookingRepository.lockUnit(unitId, client);
        if (!isLocked) {
            throw createUnitNotFoundError();
        }
    }

    async function resolvePercent(unit, client) {
        const setting = await systemSettingRepository.findByKey(
            SYSTEM_SETTING_KEYS.MAX_OVERBOOKING_PERCENT,
            client,
        );
        return resolveEffectiveOverbookingPercent(
            unit.overbookingPercentage,
            resolveMaxOverbookingPercent(setting),
        );
    }

    async function assertWithinCommercialLimit(
        { unitId, range, roomIds, excludeReservationId },
        client,
    ) {
        const unit = await overbookingRepository.findUnitCapacity(
            unitId,
            range,
            client,
        );
        if (!unit) {
            throw createUnitNotFoundError();
        }
        const occupyingStays = await overbookingRepository.findOccupyingStays(
            unitId,
            range,
            { now: clock(), excludeReservationId },
            client,
        );
        const evaluation = evaluateStayCapacity({
            range,
            rooms: unit.rooms,
            unitBlocks: unit.blocks,
            occupyingStays,
            requestedRooms: new Set(roomIds).size,
            percent: await resolvePercent(unit, client),
        });
        if (!evaluation.isAllowed) {
            throw new ConflictError(
                ERROR_CODES.OVERBOOKING_LIMIT_REACHED,
                "The unit reached its commercial capacity for the period.",
            );
        }
        return { limitReachedNights: evaluation.limitReachedNights };
    }

    return Object.freeze({ lockUnit, assertWithinCommercialLimit });
}

export const overbookingService = createOverbookingService();
