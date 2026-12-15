import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DateTime } from 'luxon';
import type { ClockState, LeaveType, Notification, Shift, TimeOffRequest, User } from '../types';

/**
 * Talks to the admin dashboard (schedule-me-now). That app owns the real data: accounts,
 * businesses, shifts and clock punches. This app signs in with the same accounts (Supabase)
 * and sends each clock tap to the admin API, so admins see it on their Time punches page.
 * Time-off requests, alerts and the worker's profile live there too.
 *
 * Set VITE_ADMIN_API_URL to the admin site (no trailing slash). The admin's CORS_ORIGIN
 * must list this site's address, or the browser blocks the calls.
 */
export const ADMIN_URL = (import.meta.env?.VITE_ADMIN_API_URL || 'https://schedule-me-now.vercel.app').replace(/\/$/, '');

export class AdminApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

// ---------- sign-in (Supabase, same project as the admin app) ----------

let client: Promise<SupabaseClient> | null = null;

/** The Supabase client. Its public settings come from the admin server, so nothing is hard-coded here. */
export function getSupabase(): Promise<SupabaseClient> {
  client ??= fetch(`${ADMIN_URL}/api/public-config`)
    .then((r) => {
      if (!r.ok) throw new Error(`Couldn’t reach the scheduling server (${r.status}).`);
      return r.json();
    })
    .then((cfg: { supabaseUrl: string; supabasePublishableKey: string }) => {
      if (!cfg.supabaseUrl || !cfg.supabasePublishableKey) throw new Error('Sign-in isn’t set up on the scheduling server yet.');
      return createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, storageKey: 'stratos-auth' },
      });
    });
  client.catch(() => {
    client = null; // allow a retry after a network error
  });
  return client;
}

export async function signIn(email: string, password: string) {
  const sb = await getSupabase();
  const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new AdminApiError(401, error.message === 'Invalid login credentials' ? 'Wrong email or password.' : error.message);
}

export async function signOut() {
  const sb = await getSupabase();
  await sb.auth.signOut();
}

async function token(): Promise<string | null> {
  const sb = await getSupabase();
  return (await sb.auth.getSession()).data.session?.access_token ?? null;
}

async function call<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const t = await token();
  if (!t) throw new AdminApiError(401, 'Please sign in.');
  const res = await fetch(`${ADMIN_URL}/api${path}`, {
    // Always ask the server, never a saved copy, so new alerts and shifts show up.
    cache: 'no-store',
    ...init,
    headers: {
      Authorization: `Bearer ${t}`,
      ...(init.json !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new AdminApiError(res.status, data.error ?? `Request failed (${res.status})`, data.code);
  return data as T;
}

// ---------- who am I ----------

export interface Me {
  id: string;
  email: string;
  name: string;
  role: 'SUPERVISOR' | 'WORKER';
  workerId: string | null;
  organizationName: string;
  /** The business's time zone: every time on screen is shown in it. */
  tz: string;
}

/** The signed-in worker, or an error that explains why this account can't use the app. */
export async function fetchMe(): Promise<Me> {
  const { user } = await call<{ user: Me | null }>('/auth/me');
  if (!user) throw new AdminApiError(403, 'This account isn’t part of a business yet. Ask your manager for an invitation.');
  if (!user.workerId) throw new AdminApiError(403, 'This is an admin account. Sign in with your worker account, or use the admin dashboard.');
  return user;
}

/** Fit the admin account into this app's User shape. The phone comes from the profile; there's no photo yet. */
export function toUser(me: Me, phone = ''): User {
  return { id: me.organizationName, name: me.name, email: me.email, phone, photoUrl: avatarFor(me.name) };
}

const avatarFor = (name: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#003178"/><text x="32" y="41" font-family="sans-serif" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">${initials(name)}</text></svg>`,
  )}`;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
    .replace(/[<>&"]/g, '');

// ---------- clock ----------

export type PunchType = 'CLOCK_IN' | 'BREAK_START' | 'BREAK_END' | 'CLOCK_OUT';

export interface ClockStatus {
  state: 'OFF' | 'WORKING' | 'ON_BREAK';
  serverTime: string;
  clockedInAt: string | null;
  breakStartedAt: string | null;
  workedSeconds: number;
  breakSeconds: number;
  shift: { assignmentId: string; name: string; startUtc: string; endUtc: string } | null;
}

export const fetchClock = () => call<ClockStatus>('/me/clock');
export const punch = (type: PunchType) => call<ClockStatus>('/me/clock', { method: 'POST', json: { type } });

/**
 * Turn the server's status into this app's timer state. Times are shifted onto this
 * device's clock, so the running timer is right even if the phone's clock is off.
 */
export function toClockState(s: ClockStatus): ClockState {
  const skew = Date.now() - new Date(s.serverTime).getTime();
  const local = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + skew).toISOString() : null);
  const openBreak = s.state === 'ON_BREAK' && s.breakStartedAt ? (new Date(s.serverTime).getTime() - new Date(s.breakStartedAt).getTime()) / 1000 : 0;
  return {
    isClockedIn: s.state !== 'OFF',
    lastClockInAt: local(s.clockedInAt),
    // While working, the timer counts on from "now" on top of the worked seconds so far.
    lastResumedAt: s.state === 'WORKING' ? new Date().toISOString() : null,
    accumulatedWorkSeconds: s.workedSeconds,
    isBreakActive: s.state === 'ON_BREAK',
    breakStartedAt: local(s.breakStartedAt),
    accumulatedBreakSeconds: Math.max(Math.round(s.breakSeconds - openBreak), 0),
  };
}

// ---------- shifts ----------

interface MyAssignment {
  id: string;
  status: 'ASSIGNED' | 'CALLED_OUT';
  shift: { id: string; name: string; localDate: string; startUtc: string; endUtc: string };
}

interface PunchSession {
  shift: { name: string } | null;
  clockInAt: string;
  clockOutAt: string | null;
  open: boolean;
  workedMinutes: number;
  breakMinutes: number;
}

const DAY = 86_400_000;
const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(Math.round(mins % 60)).padStart(2, '0')}`;
const hrs = (mins: number) => `${(Math.round((mins / 60) * 10) / 10).toFixed(1)} hrs`;

function dayParts(iso: string, tz: string) {
  const d = DateTime.fromISO(iso).setZone(tz);
  return { date: d.toFormat('LLL d'), day: d.toFormat('ccc').toUpperCase(), time: d.toFormat('hh:mm a') };
}

/** My shifts from now through the next two weeks, soonest first (called-out shifts left out). */
export async function fetchUpcomingShifts(tz: string): Promise<Shift[]> {
  const now = Date.now();
  const q = new URLSearchParams({ from: new Date(now - DAY).toISOString(), to: new Date(now + 14 * DAY).toISOString() });
  const { assignments } = await call<{ assignments: MyAssignment[] }>(`/me/shifts?${q}`);
  return assignments
    .filter((a) => a.status === 'ASSIGNED' && new Date(a.shift.endUtc).getTime() > now)
    .sort((a, b) => a.shift.startUtc.localeCompare(b.shift.startUtc))
    .map((a) => {
      const start = dayParts(a.shift.startUtc, tz);
      const mins = (new Date(a.shift.endUtc).getTime() - new Date(a.shift.startUtc).getTime()) / 60_000;
      const running = new Date(a.shift.startUtc).getTime() <= now;
      return {
        id: a.id,
        date: start.date,
        day: start.day,
        location: a.shift.name,
        status: running ? 'In Progress' : 'Upcoming',
        startTime: start.time,
        endTime: dayParts(a.shift.endUtc, tz).time,
        break: '—',
        total: hrs(mins),
        startUtc: a.shift.startUtc,
      } satisfies Shift;
    });
}

/**
 * "Good Morning" / "Good Afternoon" / "Good Evening", from the clock in the worker's time zone
 * (the business's zone from their account), so it's right even if the phone or browser is set to another zone.
 */
export function greetingFor(now: number, tz?: string): string {
  const local = DateTime.fromMillis(now).setZone(tz || 'local');
  const hour = (local.isValid ? local : DateTime.fromMillis(now)).hour;
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

/** The line on the Clock In card about the worker's next shift (the first entry of fetchUpcomingShifts). */
export function nextShiftMessage(shift: Shift | undefined, now: number, tz?: string): string {
  if (!shift?.startUtc) return 'You have no upcoming shifts in the next two weeks.';
  const zone = tz || 'local';
  const start = DateTime.fromISO(shift.startUtc).setZone(zone);
  const today = DateTime.fromMillis(now).setZone(zone).startOf('day');
  const time = start.toFormat('hh:mm a');
  if (start.toMillis() <= now) return `Your shift at ${shift.location} started at ${time}.`;
  const daysAway = Math.round(start.startOf('day').diff(today, 'days').days);
  const when = daysAway === 0 ? 'today' : daysAway === 1 ? 'tomorrow' : `on ${start.toFormat('cccc, LLL d')}`;
  return `Your next shift at ${shift.location} starts ${when} at ${time}.`;
}

/** My clock-ins over the last 30 days, newest first. */
export async function fetchPunchHistory(tz: string): Promise<Shift[]> {
  const now = Date.now();
  const q = new URLSearchParams({ from: new Date(now - 30 * DAY).toISOString(), to: new Date(now + DAY).toISOString() });
  const { sessions } = await call<{ sessions: PunchSession[] }>(`/me/clock/history?${q}`);
  return sessions.map((s) => {
    const start = dayParts(s.clockInAt, tz);
    return {
      id: s.clockInAt,
      date: start.date,
      day: start.day,
      location: s.shift?.name ?? 'Unscheduled',
      status: s.open ? 'In Progress' : 'Completed',
      startTime: start.time,
      endTime: s.clockOutAt ? dayParts(s.clockOutAt, tz).time : '—',
      break: hhmm(s.breakMinutes),
      total: hrs(s.workedMinutes),
    } satisfies Shift;
  });
}

// ---------- time off ----------

type ServerLeaveType = 'VACATION' | 'SICK' | 'PERSONAL' | 'BEREAVEMENT' | 'OTHER';
type ServerTimeOffStatus = 'PENDING' | 'APPROVED' | 'DENIED' | 'CANCELLED';

/** One row of GET /api/me/time-off: a request from this app, or time off the manager added. */
export interface ServerTimeOff {
  id: string;
  type: ServerLeaveType;
  status: ServerTimeOffStatus;
  source: 'ADMIN' | 'WORKER_APP';
  /** Business local dates, both days included. */
  startDate: string;
  endDate: string;
  startUtc: string;
  notes: string;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionNote: string;
}

const LEAVE_IN: Record<ServerLeaveType, LeaveType> = {
  VACATION: 'Vacation',
  SICK: 'Sick',
  PERSONAL: 'Personal',
  BEREAVEMENT: 'Bereavement',
  OTHER: 'Other',
};
const LEAVE_OUT = Object.fromEntries(Object.entries(LEAVE_IN).map(([k, v]) => [v, k])) as Record<LeaveType, ServerLeaveType>;
const STATUS_IN: Record<ServerTimeOffStatus, TimeOffRequest['status']> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  DENIED: 'Rejected',
  CANCELLED: 'Cancelled',
};

/** Weekdays (Mon–Fri) from start to end, both included. Dates are YYYY-MM-DD. */
export function countBusinessDays(startDate: string, endDate: string) {
  let count = 0;
  for (let d = DateTime.fromISO(startDate); d <= DateTime.fromISO(endDate); d = d.plus({ days: 1 })) {
    if (d.weekday <= 5) count += 1;
  }
  return count;
}

/** "Jul 12 - Jul 19, 2026", or "May 2, 2026" for one day. */
export function formatRequestDates(startDate: string, endDate: string) {
  const s = DateTime.fromISO(startDate);
  const e = DateTime.fromISO(endDate);
  return startDate === endDate ? e.toFormat('LLL d, yyyy') : `${s.toFormat('LLL d')} - ${e.toFormat('LLL d, yyyy')}`;
}

/** Fit the server's row into this app's request card. */
export function toTimeOffRequest(t: ServerTimeOff, now = Date.now()): TimeOffRequest {
  const type = LEAVE_IN[t.type] ?? 'Other';
  const days = DateTime.fromISO(t.endDate).diff(DateTime.fromISO(t.startDate), 'days').days + 1;
  const status = STATUS_IN[t.status];
  return {
    id: t.id,
    type,
    title: t.source === 'ADMIN' ? 'Time off (added by your manager)' : `${type === 'Other' ? 'Time Off' : type} Request`,
    dates: formatRequestDates(t.startDate, t.endDate),
    duration: `${days} ${days === 1 ? 'Day' : 'Days'}`,
    businessDays: countBusinessDays(t.startDate, t.endDate),
    status,
    approver: t.decidedBy ?? undefined,
    submissionDate: t.createdAt.slice(0, 10),
    notes: t.notes || undefined,
    decisionNote: t.decisionNote || undefined,
    // Same rule as the server: pending, or approved from this app and not started yet.
    canCancel: t.status === 'PENDING' || (t.status === 'APPROVED' && t.source === 'WORKER_APP' && new Date(t.startUtc).getTime() > now),
  };
}

export async function fetchTimeOff(): Promise<TimeOffRequest[]> {
  const { requests } = await call<{ requests: ServerTimeOff[] }>('/me/time-off');
  return requests.map((r) => toTimeOffRequest(r));
}

/** Ask for time off. It's pending until a manager approves it in the admin dashboard. */
export async function requestTimeOff(type: LeaveType, startDate: string, endDate: string, notes: string) {
  const created = await call<ServerTimeOff>('/me/time-off', { method: 'POST', json: { type: LEAVE_OUT[type], startDate, endDate, notes } });
  return toTimeOffRequest(created);
}

export async function cancelTimeOff(id: string) {
  return toTimeOffRequest(await call<ServerTimeOff>(`/me/time-off/${encodeURIComponent(id)}/cancel`, { method: 'POST' }));
}

// ---------- alerts ----------

export interface ServerAlert {
  id: string;
  kind: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

/** "Just now", "15m ago", "3h ago", "Yesterday", or a date. */
export function relativeTime(iso: string, now = Date.now()) {
  const mins = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (mins < 24 * 60) return `${Math.floor(mins / 60)}h ago`;
  if (mins < 48 * 60) return 'Yesterday';
  return DateTime.fromISO(iso).toFormat('LLL d');
}

/** Fit an alert into this app's notification card, with a button to the right screen. */
export function toNotification(a: ServerAlert, now = Date.now()): Notification {
  const timeOff = a.kind.startsWith('TIME_OFF');
  return {
    id: a.id,
    type: a.kind === 'TIME_OFF_APPROVED' ? 'approval' : a.kind === 'OPEN' ? 'reminder' : 'update',
    title: a.title,
    message: a.body,
    time: relativeTime(a.createdAt, now),
    unread: !a.read,
    action: timeOff
      ? { label: 'View Requests', type: 'view', targetScreen: 'time-off' }
      : { label: 'View Schedule', type: 'open', targetScreen: 'schedule' },
  };
}

export async function fetchAlerts(): Promise<Notification[]> {
  const { alerts } = await call<{ alerts: ServerAlert[] }>('/me/alerts?limit=50');
  return alerts.map((a) => toNotification(a));
}

export const markAlertRead = (id: string) => call<ServerAlert>(`/me/alerts/${encodeURIComponent(id)}/read`, { method: 'POST', json: { read: true } });
export const markAllAlertsRead = () => call<{ marked: number }>('/me/alerts/read-all', { method: 'POST' });

// ---------- profile ----------

export interface Profile {
  name: string;
  email: string;
  phone: string;
  organizationName: string;
  /** The Notifications switch: when off, new alerts arrive already read. */
  alertsEnabled: boolean;
}

export const fetchProfile = () => call<Profile>('/me/profile');
export const updateProfile = (patch: { phone?: string; alertsEnabled?: boolean }) => call<Profile>('/me/profile', { method: 'PATCH', json: patch });
