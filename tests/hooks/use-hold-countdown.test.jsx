import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useHoldCountdown } from "../../src/hooks/use-hold-countdown.js";
import { HOLD_PHASES } from "../../src/modules/checkout/hold-countdown.js";

const NOW = new Date("2027-03-10T15:00:00.000Z");
const FIFTEEN_MINUTES_MS = 15 * 60_000;
const EXPIRES_AT = new Date(NOW.getTime() + FIFTEEN_MINUTES_MS).toISOString();

describe("useHoldCountdown", () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(NOW);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("counts down from the server deadline", () => {
        const { result } = renderHook(() => useHoldCountdown(EXPIRES_AT));

        expect(result.current.remainingMs).toBe(FIFTEEN_MINUTES_MS);
        expect(result.current.phase).toBe(HOLD_PHASES.ACTIVE);

        act(() => {
            vi.advanceTimersByTime(60_000);
        });

        expect(result.current.remainingMs).toBe(FIFTEEN_MINUTES_MS - 60_000);
    });

    it("warns when two minutes are left", () => {
        const { result } = renderHook(() => useHoldCountdown(EXPIRES_AT));

        act(() => {
            vi.advanceTimersByTime(FIFTEEN_MINUTES_MS - 2 * 60_000);
        });

        expect(result.current.phase).toBe(HOLD_PHASES.WARNING);
        expect(result.current.isExpired).toBe(false);
    });

    it("expires at the deadline and stops ticking", () => {
        const { result } = renderHook(() => useHoldCountdown(EXPIRES_AT));

        act(() => {
            vi.advanceTimersByTime(FIFTEEN_MINUTES_MS);
        });

        expect(result.current.isExpired).toBe(true);
        expect(result.current.phase).toBe(HOLD_PHASES.EXPIRED);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("starts expired when the deadline already passed", () => {
        vi.setSystemTime(new Date(NOW.getTime() + FIFTEEN_MINUTES_MS + 1));

        const { result } = renderHook(() => useHoldCountdown(EXPIRES_AT));

        expect(result.current.isExpired).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
    });

    it("does not restart when the component renders again with the same deadline", () => {
        const { result, rerender } = renderHook(
            ({ expiresAt }) => useHoldCountdown(expiresAt),
            { initialProps: { expiresAt: EXPIRES_AT } },
        );

        act(() => {
            vi.advanceTimersByTime(5 * 60_000);
        });
        rerender({ expiresAt: EXPIRES_AT });

        expect(result.current.remainingMs).toBe(10 * 60_000);
    });

    it("does not restart when it remounts with the same deadline", () => {
        const first = renderHook(() => useHoldCountdown(EXPIRES_AT));
        act(() => {
            vi.advanceTimersByTime(5 * 60_000);
        });
        first.unmount();

        const { result } = renderHook(() => useHoldCountdown(EXPIRES_AT));

        expect(result.current.remainingMs).toBe(10 * 60_000);
    });
});
