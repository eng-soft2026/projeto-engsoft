export const HOLD_WARNING_MS = 2 * 60 * 1000;
export const HOLD_TICK_MS = 1000;

export const HOLD_PHASES = Object.freeze({
    ACTIVE: "active",
    WARNING: "warning",
    EXPIRED: "expired",
});

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

export function getRemainingMs(expiresAt, nowMs) {
    const expiresAtMs = new Date(expiresAt).getTime();
    if (Number.isNaN(expiresAtMs)) {
        return 0;
    }
    return Math.max(0, expiresAtMs - nowMs);
}

export function resolveHoldPhase(remainingMs) {
    if (remainingMs <= 0) {
        return HOLD_PHASES.EXPIRED;
    }
    if (remainingMs <= HOLD_WARNING_MS) {
        return HOLD_PHASES.WARNING;
    }
    return HOLD_PHASES.ACTIVE;
}

export function formatRemaining(remainingMs) {
    const totalSeconds = Math.ceil(Math.max(0, remainingMs) / MS_PER_SECOND);
    const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
    const seconds = totalSeconds % SECONDS_PER_MINUTE;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}
