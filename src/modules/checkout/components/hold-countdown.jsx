import { Clock } from "lucide-react";
import { joinClassNames } from "../../../utils/class-names.js";
import {
    HOLD_COUNTDOWN_LABEL,
    HOLD_WARNING_MESSAGE,
} from "../checkout-messages.js";
import { formatRemaining, HOLD_PHASES } from "../hold-countdown.js";

export function HoldCountdown({ remainingMs, phase }) {
    const isWarning = phase === HOLD_PHASES.WARNING;
    return (
        <div className="flex flex-col gap-1">
            <p
                className={joinClassNames(
                    "flex items-center gap-2 text-sm font-medium",
                    isWarning ? "text-warning" : "text-foreground",
                )}
            >
                <Clock aria-hidden="true" className="size-4" />
                <span>{HOLD_COUNTDOWN_LABEL}</span>
                <span role="timer" className="tabular-nums">
                    {formatRemaining(remainingMs)}
                </span>
            </p>
            {isWarning && (
                <p role="alert" className="text-warning text-sm">
                    {HOLD_WARNING_MESSAGE}
                </p>
            )}
        </div>
    );
}
