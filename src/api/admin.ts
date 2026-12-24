import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DateTime } from 'luxon';
import type { AlertCategory, ClockSession, ClockState, LeaveType, Notification, OpenShift, Shift, ShiftChangeRequest, ShiftChangeStatus, ShiftSummary, SwapOption, TimeOffRequest, User } from '../types';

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

/** Whether the admin server has "Continue with Google" switched on. Known once getSupabase() is ready. */
let googleSignIn = false;
export const isGoogleSignInOn = () => googleSignIn;

/** The Supabase client. Its public settings come from the admin server, so nothing is hard-coded here. */
export function getSupabase(): Promise<SupabaseClient> {
  client ??= fetch(`${ADMIN_URL}/api/public-config`)
    .then((r) => {
      if (!r.ok) throw new Error(`Couldn’t reach the scheduling server (${r.status}).`);
      return r.json();
    })
    .then((cfg: { supabaseUrl: string; supabasePublishableKey: string; googleSignIn?: boolean }) => {
      if (!cfg.supabaseUrl || !cfg.supabasePublishableKey) throw new Error('Sign-in isn’t set up on the scheduling server yet.');
      googleSignIn = cfg.googleSignIn === true;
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

/** Leave for Google; the worker comes back to this site signed in. Only returns if leaving failed. */
export async function startGoogleSignIn() {
  const sb = await getSupabase();
  const { error } = await sb.auth.signInWithOAuth({
    provider: 'google',
    // Always ask which Google account: it has to be the email the manager invited.
    options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
  });
  if (error) throw new Error('Couldn’t open Google. Please try again, or use your email and password.');
}

export async function signOut() {
  const sb = await getSupabase();
  await sb.auth.signOut();
}

/** Forget a sign-in this app can't use, on this site only: an admin who tried it stays signed in to the dashboard. */
export async function dropSignIn() {
  const sb = await getSupabase();
  await sb.auth.signOut({ scope: 'local' });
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
  /** First day of the business's week (1 = Monday … 7 = Sunday), so weekly hours match payroll. */
  weekStartsOn?: number;
}

/** Naming the email makes it clear when someone picked the wrong Google account. */
export function notInTeamMessage(email?: string): string {
  return `${email || 'This account'} isn’t part of a team yet. Sign in with the email your manager invited you with, or ask them for an invitation.`;
}

/** The signed-in worker, or an error that explains why this account can't use the app. */
export async function fetchMe(): Promise<Me> {
  const { user, email } = await call<{ user: Me | null; email?: string }>('/auth/me');
  if (!user) throw new AdminApiError(403, notInTeamMessage(email));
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

/** One clock-in → clock-out from the admin server, with its breaks and the shift it belonged to. */
export interface ServerClockSession {
  /** The clock-in punch's id. Older servers don't send it. */
  id?: string;
  shift: { name: string; localDate?: string; startUtc: string; endUtc: string } | null;
  clockInAt: string;
  clockOutAt: string | null;
  open: boolean;
  onBreak?: boolean;
  workedMinutes: number;
  breakMinutes: number;
  breaks?: { startAt: string; endAt: string | null; minutes: number }[];
  lateMinutes: number | null;
  leftEarlyMinutes: number | null;
  punches?: { id: string; type: string; atUtc: string }[];
  /** Set when an admin fixed this clock-in (newer servers only). */
  edit?: { at: string; by: string; reason: string } | null;
}

const PUNCH_TYPES = ['CLOCK_IN', 'BREAK_START', 'BREAK_END', 'CLOCK_OUT'] as const;

export function toClockSession(s: ServerClockSession): ClockSession {
  return {
    id: s.id ?? s.clockInAt,
    clockInAt: s.clockInAt,
    clockOutAt: s.clockOutAt,
    open: s.open,
    onBreak: !!s.onBreak,
    workedMinutes: s.workedMinutes,
    breakMinutes: s.breakMinutes,
    breaks: (s.breaks ?? []).map((b) => ({ startAt: b.startAt, endAt: b.endAt, minutes: b.minutes })),
    shift: s.shift ? { name: s.shift.name, startUtc: s.shift.startUtc, endUtc: s.shift.endUtc } : null,
    lateMinutes: s.lateMinutes ?? null,
    leftEarlyMinutes: s.leftEarlyMinutes ?? null,
    edit: s.edit ? { at: s.edit.at, by: s.edit.by, reason: s.edit.reason } : null,
    punches: (s.punches ?? [])
      .filter((p) => (PUNCH_TYPES as readonly string[]).includes(p.type))
      .map((p) => ({ id: p.id, type: p.type as ClockSession['punches'][number]['type'], atUtc: p.atUtc })),
  };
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
        endUtc: a.shift.endUtc,
        shiftId: a.shift.id,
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

/** My clock-ins that started in [from, to), newest first (the server allows up to two months at a time). */
export async function fetchClockHistory(from: Date, to: Date): Promise<ClockSession[]> {
  const q = new URLSearchParams({ from: from.toISOString(), to: to.toISOString() });
  const { sessions } = await call<{ sessions: ServerClockSession[] }>(`/me/clock/history?${q}`);
  return sessions.map(toClockSession);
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
  cancelledAt?: string | null;
  /** My shifts during pending or approved time off that hasn't ended (only from the list endpoint). */
  shifts?: (ServerShift & { assignmentId: string })[];
  /** Rules a pending request breaks (days left, notice, no-time-off dates). They never block it. */
  warnings?: { code: string; message: string }[];
}

/** One leave type's balance for the year. `allowance` (and `left`) is null when the business sets no limit. */
export interface LeaveBalance {
  type: LeaveType;
  allowance: number | null;
  /** Approved days. */
  used: number;
  /** Days in pending requests. */
  pending: number;
  /** Can go below 0: rules only warn. */
  left: number | null;
}

/** The business's time-off rules, from the admin dashboard's Settings page. */
export interface TimeOffRules {
  allowances: Record<LeaveType, number | null>;
  /** Days' notice each type needs (0 = none). */
  noticeDays: Record<LeaveType, number>;
  /** Whether every day counts against a balance, or only Monday to Friday. */
  countDays: 'all' | 'weekdays';
  blackouts: { start: string; end: string; label: string }[];
}

export interface TimeOffData {
  requests: TimeOffRequest[];
  balances: LeaveBalance[];
  rules: TimeOffRules;
  year: number;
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

/** Days a request uses from a balance: every day, or only weekdays, per the business's rule. */
export function countLeaveDays(startDate: string, endDate: string, countDays: TimeOffRules['countDays'] = 'all') {
  if (countDays === 'weekdays') return countBusinessDays(startDate, endDate);
  return Math.round(DateTime.fromISO(endDate).diff(DateTime.fromISO(startDate), 'days').days) + 1;
}

/** "Jul 12 - Jul 19, 2026", or "May 2, 2026" for one day. */
export function formatRequestDates(startDate: string, endDate: string) {
  const s = DateTime.fromISO(startDate);
  const e = DateTime.fromISO(endDate);
  return startDate === endDate ? e.toFormat('LLL d, yyyy') : `${s.toFormat('LLL d')} - ${e.toFormat('LLL d, yyyy')}`;
}

/** Fit the server's row into this app's request card. `tz` (the business's) is for the shift times. */
export function toTimeOffRequest(t: ServerTimeOff, now = Date.now(), tz = 'UTC'): TimeOffRequest {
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
    source: t.source === 'ADMIN' ? 'manager' : 'app',
    startDate: t.startDate,
    endDate: t.endDate,
    submittedAt: t.createdAt,
    decidedAt: t.decidedAt ?? undefined,
    cancelledAt: t.cancelledAt ?? undefined,
    scheduledShifts: (t.shifts ?? []).map((s) => ({ ...toShiftSummary(s, tz), assignmentId: s.assignmentId })),
    warnings: (t.warnings ?? []).map((w) => w.message),
  };
}

type ServerBalance = Omit<LeaveBalance, 'type'> & { type: ServerLeaveType };
interface ServerRules {
  allowances: Record<ServerLeaveType, number | null>;
  noticeDays: Record<ServerLeaveType, number>;
  countDays: 'all' | 'weekdays';
  blackouts: TimeOffRules['blackouts'];
}

const NO_RULES: TimeOffRules = {
  allowances: { Vacation: null, Sick: null, Personal: null, Bereavement: null, Other: null },
  noticeDays: { Vacation: 0, Sick: 0, Personal: 0, Bereavement: 0, Other: 0 },
  countDays: 'all',
  blackouts: [],
};

/** The server's rules and balances, with this app's leave-type names. Missing parts mean no limits. */
export function toTimeOffData(body: { requests: ServerTimeOff[]; balances?: ServerBalance[]; rules?: ServerRules; year?: number }, now = Date.now(), tz?: string): TimeOffData {
  const rules: TimeOffRules = { ...NO_RULES, allowances: { ...NO_RULES.allowances }, noticeDays: { ...NO_RULES.noticeDays } };
  if (body.rules) {
    for (const [k, v] of Object.entries(body.rules.allowances ?? {})) if (LEAVE_IN[k as ServerLeaveType]) rules.allowances[LEAVE_IN[k as ServerLeaveType]] = v;
    for (const [k, v] of Object.entries(body.rules.noticeDays ?? {})) if (LEAVE_IN[k as ServerLeaveType]) rules.noticeDays[LEAVE_IN[k as ServerLeaveType]] = v;
    rules.countDays = body.rules.countDays === 'weekdays' ? 'weekdays' : 'all';
    rules.blackouts = body.rules.blackouts ?? [];
  }
  return {
    requests: body.requests.map((r) => toTimeOffRequest(r, now, tz)),
    balances: (body.balances ?? []).filter((b) => LEAVE_IN[b.type]).map((b) => ({ ...b, type: LEAVE_IN[b.type] })),
    rules,
    year: body.year ?? new Date(now).getFullYear(),
  };
}

export async function fetchTimeOff(tz?: string): Promise<TimeOffData> {
  return toTimeOffData(await call<Parameters<typeof toTimeOffData>[0]>('/me/time-off'), Date.now(), tz);
}

/** What a request would break (days left, notice, no-time-off dates), without sending it. */
export async function checkTimeOff(type: LeaveType, startDate: string, endDate: string): Promise<string[]> {
  const { warnings } = await call<{ warnings: { message: string }[] }>('/me/time-off/check', { method: 'POST', json: { type: LEAVE_OUT[type], startDate, endDate } });
  return warnings.map((w) => w.message);
}

/** Ask for time off. It's pending until a manager approves it in the admin dashboard. Warnings come back but never stop it. */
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
  /** Set on time-off decisions: the request it's about. */
  timeOffId?: string | null;
  /** The shift it's about, when there is one. */
  shiftId?: string | null;
  /** Punch-fix alerts: the clock-in (session id) that a manager added or fixed. */
  punchId?: string | null;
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

/** Alerts about pickups, swaps and open shifts open the Shift Changes screen. */
const SHIFT_CHANGE_KINDS = /^(OPEN|PICKUP_|SWAP_)/;
/** The worker no longer has the shift these are about, so there's nothing to point at on the Schedule. */
const SHIFT_GONE_KINDS = new Set(['UNASSIGNED', 'CALLOUT']);

/** A manager added, fixed or removed one of the worker's clock-ins. */
const PUNCH_KINDS = /^PUNCH_/;

/** Which filter on the Alerts screen an alert kind belongs to. (Clock-in fixes count as Schedule.) */
export function alertCategory(kind: string): AlertCategory {
  if (kind.startsWith('TIME_OFF')) return 'time-off';
  if (SHIFT_CHANGE_KINDS.test(kind)) return 'shift-changes';
  return 'schedule';
}

/** Fit an alert into this app's notification card, with a button to the exact shift or request. */
export function toNotification(a: ServerAlert, now = Date.now()): Notification {
  const category = alertCategory(a.kind);
  const shiftId = a.shiftId ?? undefined;
  let action: Notification['action'];
  if (PUNCH_KINDS.test(a.kind)) {
    action = a.punchId
      ? { label: 'View Clock-in', type: 'view', targetScreen: 'clock-session', targetId: a.punchId }
      : { label: 'View Clock History', type: 'view', targetScreen: 'history' };
  } else if (category === 'time-off') {
    action = a.timeOffId
      ? { label: 'View Request', type: 'view', targetScreen: 'time-off-detail', targetId: a.timeOffId }
      : { label: 'View Requests', type: 'view', targetScreen: 'time-off' };
  } else if (category === 'shift-changes') {
    const label = a.kind === 'OPEN' ? (shiftId ? 'View Open Shift' : 'View Open Shifts') : a.kind === 'SWAP_REQUEST' ? 'Answer Request' : shiftId ? 'View Request' : 'View Shift Changes';
    action = { label, type: 'view', targetScreen: 'shift-changes', ...(shiftId ? { targetId: shiftId } : {}) };
  } else if (shiftId && !SHIFT_GONE_KINDS.has(a.kind)) {
    action = { label: 'View Shift', type: 'open', targetScreen: 'schedule', targetId: shiftId };
  } else {
    action = { label: 'View Schedule', type: 'open', targetScreen: 'schedule' };
  }
  return {
    id: a.id,
    category,
    type: a.kind === 'TIME_OFF_APPROVED' ? 'approval' : a.kind === 'OPEN' || a.kind === 'SWAP_REQUEST' ? 'reminder' : 'update',
    title: a.title,
    message: a.body,
    time: relativeTime(a.createdAt, now),
    unread: !a.read,
    action,
  };
}

export async function fetchAlerts(): Promise<Notification[]> {
  const { alerts } = await call<{ alerts: ServerAlert[] }>('/me/alerts?limit=50');
  return alerts.map((a) => toNotification(a));
}

/** Mark one alert read, or unread again. */
export const setAlertRead = (id: string, read: boolean) => call<ServerAlert>(`/me/alerts/${encodeURIComponent(id)}/read`, { method: 'POST', json: { read } });
export const markAllAlertsRead = () => call<{ marked: number }>('/me/alerts/read-all', { method: 'POST' });

// ---------- shift changes: pickups, swaps and call-outs ----------

interface ServerShift {
  id: string;
  name: string;
  localDate: string;
  startUtc: string;
  endUtc: string;
}

/** One row of GET /api/me/shift-requests. */
export interface ServerShiftRequest {
  id: string;
  type: 'PICKUP' | 'SWAP';
  status: 'WAITING_FOR_COWORKER' | 'PENDING' | 'APPROVED' | 'DENIED' | 'DECLINED' | 'CANCELLED';
  requester: { id: string; name: string };
  /** What the requester gets: the open shift, or the coworker's shift. */
  shift: ServerShift;
  /** Swap only: the requester's own shift (null if it was removed). */
  giveShift?: ServerShift | null;
  coworker: { id: string; name: string } | null;
  note: string;
  decidedBy: string | null;
  decisionNote: string;
  direction: 'OUTGOING' | 'INCOMING';
  canCancel: boolean;
  canRespond: boolean;
}

const CHANGE_STATUS: Record<ServerShiftRequest['status'], ShiftChangeStatus> = {
  WAITING_FOR_COWORKER: 'Waiting for coworker',
  PENDING: 'Pending',
  APPROVED: 'Approved',
  DENIED: 'Denied',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
};

/** A shift's day, date and hours in the business's time zone. */
export function toShiftSummary(s: ServerShift, tz: string): ShiftSummary {
  const start = dayParts(s.startUtc, tz);
  return { id: s.id, name: s.name, day: start.day, date: start.date, time: `${start.time} - ${dayParts(s.endUtc, tz).time}`, startUtc: s.startUtc };
}

/**
 * Fit a pickup or swap request into this app's shape. For a swap a coworker asked me for,
 * "gives" and "gets" are from my side: I give my shift (their `shift`) and get theirs.
 */
export function toShiftChangeRequest(r: ServerShiftRequest, tz: string): ShiftChangeRequest {
  const incoming = r.direction === 'INCOMING';
  const summary = (s: ServerShift | null | undefined) => (s ? toShiftSummary(s, tz) : null);
  const title =
    r.type === 'PICKUP'
      ? `Pick up ${r.shift.name}`
      : incoming
        ? `${r.requester.name} wants to swap with you`
        : `Swap with ${r.coworker?.name ?? 'a coworker'}`;
  return {
    id: r.id,
    type: r.type === 'PICKUP' ? 'Pickup' : 'Swap',
    status: CHANGE_STATUS[r.status],
    direction: incoming ? 'incoming' : 'outgoing',
    title,
    gives: r.type === 'PICKUP' ? null : incoming ? summary(r.shift) : summary(r.giveShift),
    gets: r.type === 'PICKUP' ? summary(r.shift) : incoming ? summary(r.giveShift) : summary(r.shift),
    note: r.note || undefined,
    decisionNote: r.decisionNote || undefined,
    decidedBy: r.decidedBy ?? undefined,
    canCancel: r.canCancel,
    canRespond: r.canRespond,
  };
}

/** Open shifts in the next two weeks I could ask to pick up. */
export async function fetchOpenShifts(tz: string): Promise<OpenShift[]> {
  const { shifts } = await call<{ shifts: (ServerShift & { spotsOpen: number; myRequestId: string | null })[] }>('/me/open-shifts');
  return shifts.map((s) => ({ ...toShiftSummary(s, tz), spotsOpen: s.spotsOpen, myRequestId: s.myRequestId }));
}

export async function fetchShiftChangeRequests(tz: string): Promise<ShiftChangeRequest[]> {
  const { requests } = await call<{ requests: ServerShiftRequest[] }>('/me/shift-requests');
  return requests.map((r) => toShiftChangeRequest(r, tz));
}

/** Ask to pick up an open shift. It's pending until a manager approves it. */
export const requestPickup = (shiftId: string, note = '') => call<{ id: string }>('/me/shift-requests', { method: 'POST', json: { type: 'PICKUP', shiftId, note } });

/** Coworkers' shifts I could swap my shift (an assignment id from fetchUpcomingShifts) for. */
export async function fetchSwapOptions(assignmentId: string, tz: string): Promise<SwapOption[]> {
  const { options } = await call<{ options: { assignmentId: string; shift: ServerShift; coworker: { name: string } }[] }>(
    `/me/swap-options?${new URLSearchParams({ assignmentId })}`,
  );
  return options.map((o) => ({ assignmentId: o.assignmentId, coworker: o.coworker.name, shift: toShiftSummary(o.shift, tz) }));
}

/** Ask a coworker to swap. They accept or decline first, then a manager approves. */
export const requestSwap = (assignmentId: string, targetAssignmentId: string, note = '') =>
  call<{ id: string }>('/me/shift-requests', { method: 'POST', json: { type: 'SWAP', assignmentId, targetAssignmentId, note } });

export const cancelShiftChange = (id: string) => call<{ id: string }>(`/me/shift-requests/${encodeURIComponent(id)}/cancel`, { method: 'POST' });

/** Answer a coworker's swap request. */
export const respondToSwap = (id: string, accept: boolean) =>
  call<{ id: string }>(`/me/shift-requests/${encodeURIComponent(id)}/${accept ? 'accept' : 'decline'}`, { method: 'POST' });

/** Call out of one of my shifts. It takes effect at once and my manager is told. */
export const callOut = (assignmentId: string, reason: string) =>
  call<{ id: string; status: string }>(`/me/assignments/${encodeURIComponent(assignmentId)}/callout`, { method: 'POST', json: { reason } });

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

// ---------- phone alerts (Web Push) ----------
// The browser's push "subscription" for this phone is saved with the worker, so the server can
// alert it about new shifts, approved time off and swaps. See src/lib/push.ts.

export interface PushSubscriptionJson {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
export const fetchPushKey = () => call<{ publicKey: string | null }>('/push/key');
export const savePushSubscription = (subscription: PushSubscriptionJson) =>
  call<{ ok: boolean; devices: number }>('/push/subscriptions', { method: 'POST', json: { app: 'worker', subscription } });
export const deletePushSubscription = (endpoint: string) => call<{ ok: boolean }>('/push/subscriptions', { method: 'DELETE', json: { endpoint } });
export const sendPushTest = () => call<{ devices: number }>('/push/test', { method: 'POST', json: { app: 'worker' } });
