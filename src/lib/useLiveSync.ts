import { useEffect, useRef } from 'react';

/** How often to check the admin dashboard for new alerts while the app is open. */
export const ALERTS_POLL_MS = 15_000;
/** How often to re-check the clock (e.g. clocked out from another phone). */
export const CLOCK_POLL_MS = 60_000;

interface LiveSyncHandlers {
  refreshAlerts: () => unknown;
  refreshClock: () => unknown;
  /** Everything else worth reloading when the app comes back to the front. */
  refreshOnReturn: () => unknown;
}

/**
 * Keep the app in step with the server while it's on screen: alerts every 15 seconds,
 * the clock every minute, and everything when the worker switches back to the app.
 * Nothing is polled while the app is hidden, to save the phone's battery and data.
 */
export function useLiveSync(enabled: boolean, handlers: LiveSyncHandlers) {
  // Always call the latest handlers without restarting the timers on every render.
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    if (!enabled) return;
    const visible = () => document.visibilityState === 'visible';
    const alertsTimer = window.setInterval(() => {
      if (visible()) void latest.current.refreshAlerts();
    }, ALERTS_POLL_MS);
    const clockTimer = window.setInterval(() => {
      if (visible()) void latest.current.refreshClock();
    }, CLOCK_POLL_MS);
    const onReturn = () => {
      if (!visible()) return;
      void latest.current.refreshClock();
      void latest.current.refreshAlerts();
      void latest.current.refreshOnReturn();
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    return () => {
      window.clearInterval(alertsTimer);
      window.clearInterval(clockTimer);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
    };
  }, [enabled]);
}
