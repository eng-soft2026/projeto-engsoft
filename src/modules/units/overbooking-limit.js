import { PLATFORM_MAX_OVERBOOKING_PERCENT } from "../../constants/unit.js";

export function resolveMaxOverbookingPercent(setting) {
    const configured = Number.parseInt(setting?.value, 10);
    if (Number.isNaN(configured)) {
        return PLATFORM_MAX_OVERBOOKING_PERCENT;
    }
    return Math.min(configured, PLATFORM_MAX_OVERBOOKING_PERCENT);
}

export function resolveEffectiveOverbookingPercent(unitPercent, maxPercent) {
    return Math.max(0, Math.min(unitPercent, maxPercent));
}
