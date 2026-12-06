"use client";

import { useEffect, useState } from "react";
import {
    getRemainingMs,
    HOLD_TICK_MS,
    resolveHoldPhase,
} from "../modules/checkout/hold-countdown.js";

export function useHoldCountdown(expiresAt) {
    const [remainingMs, setRemainingMs] = useState(() =>
        getRemainingMs(expiresAt, Date.now()),
    );

    useEffect(() => {
        function tick() {
            const next = getRemainingMs(expiresAt, Date.now());
            setRemainingMs(next);
            return next;
        }
        if (tick() <= 0) {
            return undefined;
        }
        const intervalId = setInterval(() => {
            if (tick() <= 0) {
                clearInterval(intervalId);
            }
        }, HOLD_TICK_MS);
        return () => clearInterval(intervalId);
    }, [expiresAt]);

    const phase = resolveHoldPhase(remainingMs);
    return { remainingMs, phase, isExpired: remainingMs <= 0 };
}
