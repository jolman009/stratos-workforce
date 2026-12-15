/** Small display helpers shared by several screens. */

/** "3h 25m" from a number of seconds. */
export function formatHoursAndMinutes(totalSeconds: number): string {
  const totalMinutes = Math.max(Math.floor(totalSeconds / 60), 0);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${hours}h ${minutes}m`;
}

/** Whole seconds since an ISO time (0 if there isn't one). */
export function getElapsedSeconds(iso: string | null, now = Date.now()): number {
  if (!iso) return 0;
  return Math.max(Math.floor((now - new Date(iso).getTime()) / 1000), 0);
}

/** A time like "09:05 PM", in the worker's time zone (the business's) when known, else this device's. */
export function formatClockTime(date: Date, tz?: string) {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', ...(tz ? { timeZone: tz } : {}) });
}

/** "00:15" (hours:minutes) for break usage. */
export function formatBreakDuration(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
}

/** Today's date as YYYY-MM-DD in this device's time zone (not UTC), for date inputs. */
export function getTodayDateInputValue() {
  // The local date, so late-evening requests don't jump to tomorrow.
  return new Date().toLocaleDateString('en-CA');
}
