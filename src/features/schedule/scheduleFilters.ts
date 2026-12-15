import { DateTime } from 'luxon';
import { matchesQuery } from '../../lib/search';
import type { Shift } from '../../types';

export type ShiftWhen = 'all' | 'today' | 'week';
export type ShiftSort = 'soonest' | 'latest' | 'longest';

/** What the worker typed and picked above the shift list. */
export interface ShiftView {
  query: string;
  when: ShiftWhen;
  /** A shift name ("Front desk"), or null for every one. */
  place: string | null;
  sort: ShiftSort;
}

export const DEFAULT_SHIFT_VIEW: ShiftView = { query: '', when: 'all', place: null, sort: 'soonest' };

export const SHIFT_WHEN_OPTIONS: { id: ShiftWhen; label: string }[] = [
  { id: 'all', label: 'Next 2 weeks' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Next 7 days' },
];

export const SHIFT_SORT_OPTIONS: { id: ShiftSort; label: string }[] = [
  { id: 'soonest', label: 'Soonest first' },
  { id: 'latest', label: 'Latest first' },
  { id: 'longest', label: 'Longest first' },
];

/** The different shift names in the list, A to Z: the "place" chips. */
export function shiftPlaces(shifts: Shift[]): string[] {
  return [...new Set(shifts.map((s) => s.location).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

const minutesOf = (s: Shift) => (s.startUtc && s.endUtc ? (Date.parse(s.endUtc) - Date.parse(s.startUtc)) / 60_000 : 0);

/** Words a worker might type to find a shift: its name, day and date in a few spellings, and its hours. */
function searchTexts(s: Shift, tz: string) {
  const texts = [s.location, s.day, s.date, s.startTime, s.endTime, s.status];
  if (s.startUtc) {
    const d = DateTime.fromISO(s.startUtc).setZone(tz);
    texts.push(d.toFormat('cccc'), d.toFormat('LLLL d'), d.toFormat('L/d'));
  }
  return texts;
}

/** The shifts to list for the worker's search, chips and sort. */
export function applyShiftView(shifts: Shift[], view: ShiftView, tz: string, now = Date.now()): Shift[] {
  const today = DateTime.fromMillis(now).setZone(tz).toISODate();
  const inWhen = (s: Shift) => {
    if (view.when === 'all' || !s.startUtc) return true;
    const start = Date.parse(s.startUtc);
    if (view.when === 'today') return s.status === 'In Progress' || DateTime.fromMillis(start).setZone(tz).toISODate() === today;
    return start < now + 7 * 86_400_000;
  };
  const list = shifts.filter((s) => inWhen(s) && (!view.place || s.location === view.place) && matchesQuery(searchTexts(s, tz), view.query));
  const byStart = (a: Shift, b: Shift) => (a.startUtc ?? '').localeCompare(b.startUtc ?? '');
  if (view.sort === 'latest') return list.sort((a, b) => byStart(b, a));
  if (view.sort === 'longest') return list.sort((a, b) => minutesOf(b) - minutesOf(a) || byStart(a, b));
  return list.sort(byStart);
}

/** True when the worker has narrowed or reordered the list. */
export const isShiftViewChanged = (v: ShiftView) => v.query.trim() !== '' || v.when !== 'all' || v.place !== null || v.sort !== 'soonest';
