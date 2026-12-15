import { useCallback, useRef, useState } from 'react';
import { DateTime } from 'luxon';
import { fetchClockHistory } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { matchesQuery } from '../../lib/search';
import type { ClockSession } from '../../types';

const DAY = 86_400_000;
/** How far back each load reaches. The server allows up to two months per request. */
export const PAGE_DAYS = 30;
/** Don't page back further than this. */
export const MAX_DAYS_BACK = 365;

// ---------- pure helpers (tested in server/features.test.ts) ----------

/** "1h 05m", "45m". */
export function formatDuration(minutes: number) {
  const m = Math.max(Math.round(minutes), 0);
  const h = Math.floor(m / 60);
  return h ? `${h}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
}

/** "7.5 hrs" */
export function formatHours(minutes: number) {
  return `${(Math.round((minutes / 60) * 10) / 10).toFixed(1)} hrs`;
}

/** "9:02 AM" in the business's time zone. */
export function formatTime(iso: string, tz: string) {
  return DateTime.fromISO(iso).setZone(tz).toFormat('h:mm a');
}

/** Minutes within this much of the scheduled time count as on time. */
export const GRACE_MINUTES = 5;

/** How the clock-in compared to the shift's start: "On time", "12 min late", "8 min early", or null without a shift. */
export function arrivalLabel(s: Pick<ClockSession, 'lateMinutes'>): { text: string; tone: 'ok' | 'late' | 'early' } | null {
  if (s.lateMinutes == null) return null;
  if (Math.abs(s.lateMinutes) <= GRACE_MINUTES) return { text: 'On time', tone: 'ok' };
  return s.lateMinutes > 0 ? { text: `${s.lateMinutes} min late`, tone: 'late' } : { text: `${-s.lateMinutes} min early`, tone: 'early' };
}

/** How the clock-out compared to the shift's end: "Left 10 min early", "Stayed 15 min over", "On time". */
export function departureLabel(s: Pick<ClockSession, 'leftEarlyMinutes'>): { text: string; tone: 'ok' | 'late' | 'early' } | null {
  if (s.leftEarlyMinutes == null) return null;
  if (Math.abs(s.leftEarlyMinutes) <= GRACE_MINUTES) return { text: 'On time', tone: 'ok' };
  return s.leftEarlyMinutes > 0 ? { text: `Left ${s.leftEarlyMinutes} min early`, tone: 'late' } : { text: `Stayed ${-s.leftEarlyMinutes} min over`, tone: 'early' };
}

export interface WeekGroup {
  /** "2026-12-13": the first day of the week, in the business's time zone. */
  key: string;
  label: string;
  workedMinutes: number;
  sessions: ClockSession[];
}

/**
 * Group sessions (newest first) by the business's week, so the totals match payroll.
 * `weekStartsOn` is 1 = Monday … 7 = Sunday (Sunday if unknown). A session counts toward the week it started in.
 */
export function groupByWeek(sessions: ClockSession[], tz: string, weekStartsOn = 7, now = Date.now()): WeekGroup[] {
  const start = (iso: string | number) => {
    const d = (typeof iso === 'number' ? DateTime.fromMillis(iso) : DateTime.fromISO(iso)).setZone(tz).startOf('day');
    return d.minus({ days: (d.weekday - weekStartsOn + 7) % 7 });
  };
  const thisWeek = start(now).toISODate();
  const lastWeek = start(now).minus({ weeks: 1 }).toISODate();
  const groups = new Map<string, WeekGroup>();
  for (const s of [...sessions].sort((a, b) => b.clockInAt.localeCompare(a.clockInAt))) {
    const first = start(s.clockInAt);
    const key = first.toISODate()!;
    let g = groups.get(key);
    if (!g) {
      const label = key === thisWeek ? 'This week' : key === lastWeek ? 'Last week' : `Week of ${first.toFormat('LLL d')}`;
      g = { key, label, workedMinutes: 0, sessions: [] };
      groups.set(key, g);
    }
    g.sessions.push(s);
    g.workedMinutes += s.workedMinutes;
  }
  return [...groups.values()];
}

export interface TimelineStep {
  kind: 'in' | 'break' | 'out' | 'open';
  title: string;
  time: string;
  detail?: string;
}

/** What happened in one session, oldest first: clocked in, each break, clocked out (or still working). */
export function sessionTimeline(s: ClockSession, tz: string): TimelineStep[] {
  const t = (iso: string) => formatTime(iso, tz);
  const steps: TimelineStep[] = [{ kind: 'in', title: 'Clocked in', time: t(s.clockInAt), detail: arrivalLabel(s)?.text }];
  s.breaks.forEach((b, i) => {
    const name = s.breaks.length > 1 ? `Break ${i + 1}` : 'Break';
    steps.push(
      b.endAt
        ? { kind: 'break', title: name, time: `${t(b.startAt)} – ${t(b.endAt)}`, detail: formatDuration(b.minutes) }
        : { kind: 'break', title: `${name} (still on it)`, time: `since ${t(b.startAt)}`, detail: formatDuration(b.minutes) },
    );
  });
  if (s.clockOutAt) steps.push({ kind: 'out', title: 'Clocked out', time: t(s.clockOutAt), detail: departureLabel(s)?.text });
  else steps.push({ kind: 'open', title: s.onBreak ? 'On a break now' : 'Still clocked in', time: 'now' });
  return steps;
}

/** Add an older page to what's loaded, keeping one copy of each session, newest first. */
export function mergeSessions(current: ClockSession[], more: ClockSession[]) {
  const byId = new Map(current.map((s) => [s.id, s]));
  for (const s of more) if (!byId.has(s.id)) byId.set(s.id, s);
  return [...byId.values()].sort((a, b) => b.clockInAt.localeCompare(a.clockInAt));
}

// ---------- search, filter and sort ----------

export type SessionFilter = 'all' | 'late' | 'left-early' | 'breaks' | 'unscheduled';
export type SessionSort = 'newest' | 'oldest' | 'longest';

/** What the worker typed and picked above the clock history. */
export interface SessionView {
  query: string;
  filter: SessionFilter;
  sort: SessionSort;
}

export const DEFAULT_SESSION_VIEW: SessionView = { query: '', filter: 'all', sort: 'newest' };

export const SESSION_FILTERS: { id: SessionFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'late', label: 'Late' },
  { id: 'left-early', label: 'Left early' },
  { id: 'breaks', label: 'With breaks' },
  { id: 'unscheduled', label: 'Unscheduled' },
];

export const SESSION_SORTS: { id: SessionSort; label: string }[] = [
  { id: 'newest', label: 'Newest first' },
  { id: 'oldest', label: 'Oldest first' },
  { id: 'longest', label: 'Most hours' },
];

const FILTER_TEST: Record<SessionFilter, (s: ClockSession) => boolean> = {
  all: () => true,
  late: (s) => (s.lateMinutes ?? 0) > GRACE_MINUTES,
  'left-early': (s) => (s.leftEarlyMinutes ?? 0) > GRACE_MINUTES,
  breaks: (s) => s.breakMinutes > 0 || s.breaks.length > 0,
  unscheduled: (s) => !s.shift,
};

/** Words a worker might type to find a clock-in: the shift name, the day and date in a few spellings, and its times. */
function sessionTexts(s: ClockSession, tz: string) {
  const d = DateTime.fromISO(s.clockInAt).setZone(tz);
  return [
    s.shift?.name ?? 'Unscheduled',
    d.toFormat('cccc'),
    d.toFormat('ccc'),
    d.toFormat('LLL d'),
    d.toFormat('LLLL d'),
    d.toFormat('L/d'),
    formatTime(s.clockInAt, tz),
    s.clockOutAt ? formatTime(s.clockOutAt, tz) : 'in progress',
  ];
}

/** How many loaded clock-ins each chip holds (for the numbers on the chips). */
export function countSessions(sessions: ClockSession[]): Record<SessionFilter, number> {
  const counts = { all: 0, late: 0, 'left-early': 0, breaks: 0, unscheduled: 0 } as Record<SessionFilter, number>;
  for (const s of sessions) for (const f of SESSION_FILTERS) if (FILTER_TEST[f.id](s)) counts[f.id] += 1;
  return counts;
}

/** The clock-ins matching the search and chip, in the chosen order. */
export function applySessionView(sessions: ClockSession[], view: SessionView, tz: string): ClockSession[] {
  const list = sessions.filter((s) => FILTER_TEST[view.filter](s) && matchesQuery(sessionTexts(s, tz), view.query));
  if (view.sort === 'oldest') return list.sort((a, b) => a.clockInAt.localeCompare(b.clockInAt));
  if (view.sort === 'longest') return list.sort((a, b) => b.workedMinutes - a.workedMinutes || b.clockInAt.localeCompare(a.clockInAt));
  return list.sort((a, b) => b.clockInAt.localeCompare(a.clockInAt));
}

export const isSessionViewChanged = (v: SessionView) => v.query.trim() !== '' || v.filter !== 'all' || v.sort !== 'newest';

// ---------- the hook ----------

/** The worker's past clock-ins: the last 30 days, then older pages on request. */
export function useClockHistory({ feedback }: { feedback: Pick<Feedback, 'showError'> }) {
  const { showError } = feedback;
  const [sessions, setSessions] = useState<ClockSession[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  /** Everything from this moment on is loaded. */
  const [loadedFrom, setLoadedFrom] = useState<number | null>(null);
  const loadedFromRef = useRef<number | null>(null);
  // Search, chip and sort; kept here so they're still set after opening a clock-in and coming back.
  const [view, setView] = useState<SessionView>(DEFAULT_SESSION_VIEW);

  /** Reload the newest page (keeps any older pages already loaded). */
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const now = Date.now();
      const from = loadedFromRef.current ?? now - PAGE_DAYS * DAY;
      const fresh = await fetchClockHistory(new Date(Math.max(from, now - 60 * DAY)), new Date(now + DAY));
      setSessions((cur) => mergeSessions(fresh, cur.filter((s) => Date.parse(s.clockInAt) < now - 60 * DAY)));
      if (loadedFromRef.current == null) {
        loadedFromRef.current = from;
        setLoadedFrom(from);
      }
    } catch (error) {
      showError('Could not load your clock history.', error);
    } finally {
      setLoading(false);
    }
  }, [showError]);

  const canLoadOlder = loadedFrom != null && loadedFrom > Date.now() - MAX_DAYS_BACK * DAY;

  const loadOlder = useCallback(async () => {
    const to = loadedFromRef.current;
    if (to == null) return;
    setLoadingOlder(true);
    try {
      const from = to - PAGE_DAYS * DAY;
      const older = await fetchClockHistory(new Date(from), new Date(to));
      setSessions((cur) => mergeSessions(cur, older));
      loadedFromRef.current = from;
      setLoadedFrom(from);
    } catch (error) {
      showError('Could not load older clock-ins.', error);
    } finally {
      setLoadingOlder(false);
    }
  }, [showError]);

  const reset = () => {
    setSessions([]);
    setSelectedId(null);
    loadedFromRef.current = null;
    setLoadedFrom(null);
    setView(DEFAULT_SESSION_VIEW);
  };

  return {
    sessions,
    loading,
    loadingOlder,
    loadedFrom,
    canLoadOlder,
    refresh,
    loadOlder,
    reset,
    selected: sessions.find((s) => s.id === selectedId) ?? null,
    select: setSelectedId,
    view,
    setView,
  };
}

export type ClockHistoryController = ReturnType<typeof useClockHistory>;
