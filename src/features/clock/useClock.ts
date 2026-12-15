import { useCallback, useEffect, useState } from 'react';
import { BREAK_LIMIT_SECONDS, INITIAL_CLOCK_STATE } from '../../appState';
import { fetchClock, punch, toClockState, type PunchType } from '../../api/admin';
import { getElapsedSeconds } from '../../lib/format';
import type { Feedback } from '../../lib/feedback';
import { ClockState } from '../../types';

interface UseClockOptions {
  feedback: Pick<Feedback, 'showError' | 'clearError'>;
  /** Called after a successful clock-out, e.g. to reload the clock history. */
  onClockedOut?: () => unknown;
}

/**
 * Clock in, breaks and clock out. Every tap goes to the admin dashboard, and the time
 * recorded is always the server's, never this phone's. The phone only counts the seconds
 * on screen between server updates.
 */
export function useClock({ feedback, onClockedOut }: UseClockOptions) {
  const { showError, clearError } = feedback;
  const [clockState, setClockState] = useState<ClockState>(INITIAL_CLOCK_STATE);
  const [isBusy, setIsBusy] = useState(false);
  const [now, setNow] = useState(Date.now());

  /** Reload the clock from the server (it's the source of truth, e.g. after clocking in on another phone). */
  const refresh = useCallback(async () => {
    try {
      setClockState(toClockState(await fetchClock()));
    } catch (error) {
      showError('Could not load your clock status.', error);
    }
  }, [showError]);

  // Tick once a second while on the clock, so the timers on screen move.
  useEffect(() => {
    if (!clockState.isClockedIn && !clockState.isBreakActive) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [clockState.isBreakActive, clockState.isClockedIn]);

  /** Send one clock tap to the admin dashboard. The server records the time, not this phone. */
  const sendPunch = async (type: PunchType, errorMessage: string) => {
    if (isBusy) return;
    setIsBusy(true);
    clearError();
    try {
      setClockState(toClockState(await punch(type)));
      if (type === 'CLOCK_OUT') await onClockedOut?.();
    } catch (error) {
      showError(errorMessage, error);
      await refresh(); // e.g. already clocked in on another device
    } finally {
      setIsBusy(false);
    }
  };

  const clockIn = () => sendPunch('CLOCK_IN', 'Could not clock in.');
  const clockOut = () => sendPunch('CLOCK_OUT', 'Could not clock out.');
  const startBreak = async () => {
    if (!clockState.isClockedIn || clockState.isBreakActive) return;
    await sendPunch('BREAK_START', 'Could not start break.');
  };
  // A break isn't ended automatically: the timer stops at 0 and the worker taps Stop Break,
  // so the break length the admin sees is the real one.
  const stopBreak = async () => {
    if (!clockState.isBreakActive) return;
    await sendPunch('BREAK_END', 'Could not stop break.');
  };

  const reset = () => setClockState(INITIAL_CLOCK_STATE);

  return { clockState, isBusy, refresh, clockIn, clockOut, startBreak, stopBreak, reset, ...clockTimings(clockState, now) };
}

/** The numbers shown on the dashboard, worked out from the server's clock state and the current time. */
export function clockTimings(clockState: ClockState, now: number) {
  const activeWorkSeconds =
    clockState.isClockedIn && !clockState.isBreakActive && clockState.lastResumedAt ? getElapsedSeconds(clockState.lastResumedAt, now) : 0;
  const totalWorkedSeconds = clockState.accumulatedWorkSeconds + activeWorkSeconds;
  const currentBreakElapsed =
    clockState.isBreakActive && clockState.breakStartedAt ? Math.min(getElapsedSeconds(clockState.breakStartedAt, now), BREAK_LIMIT_SECONDS) : 0;
  const breakTimeRemaining = clockState.isBreakActive ? Math.max(BREAK_LIMIT_SECONDS - currentBreakElapsed, 0) : BREAK_LIMIT_SECONDS;
  const totalBreakSeconds =
    clockState.accumulatedBreakSeconds + (clockState.isBreakActive && clockState.breakStartedAt ? getElapsedSeconds(clockState.breakStartedAt, now) : 0);
  return { totalWorkedSeconds, breakTimeRemaining, totalBreakSeconds };
}

export type ClockController = ReturnType<typeof useClock>;
