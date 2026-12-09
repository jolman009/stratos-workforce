import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DateTime } from 'luxon';
import type { ClockState, Shift, User } from '../types';

/**
 * Talks to the admin dashboard (schedule-me-now). That app owns the real data: accounts,
 * businesses, shifts and clock punches. This app signs in with the same accounts (Supabase)
 * and sends each clock tap to the admin API, so admins see it on their Time punches page.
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

/** Fit the admin account into this app's User shape. Phone and photo aren't kept by the admin app yet. */
export function toUser(me: Me): User {
  return { id: me.organizationName, name: me.name, email: me.email, phone: '', photoUrl: avatarFor(me.name) };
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
      } satisfies Shift;
    });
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
