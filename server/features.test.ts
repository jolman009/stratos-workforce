import assert from 'node:assert/strict';
import { INITIAL_CLOCK_STATE } from '../src/appState';
import { clockTimings } from '../src/features/clock/useClock';
import { computeBalances, validateTimeOffForm } from '../src/features/time-off/useTimeOff';
import type { TimeOffRequest } from '../src/types';

// Checks for the logic that moved out of StratosApp.tsx into the feature hooks (Phase 1 split).

// ---------- clock timings ----------
{
  const now = Date.parse('2026-12-15T15:00:00Z');
  const minutesAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  const off = clockTimings(INITIAL_CLOCK_STATE, now);
  assert.deepEqual(off, { totalWorkedSeconds: 0, breakTimeRemaining: 15 * 60, totalBreakSeconds: 0 });

  // Working for 30 minutes since the last resume, plus 1 hour banked before a break.
  const working = clockTimings({ ...INITIAL_CLOCK_STATE, isClockedIn: true, lastResumedAt: minutesAgo(30), accumulatedWorkSeconds: 3600, accumulatedBreakSeconds: 300 }, now);
  assert.equal(working.totalWorkedSeconds, 3600 + 30 * 60);
  assert.equal(working.totalBreakSeconds, 300);
  assert.equal(working.breakTimeRemaining, 15 * 60, 'full break available while working');

  // On a break for 5 minutes: the work timer stops and the break counts down.
  const onBreak = clockTimings({ ...INITIAL_CLOCK_STATE, isClockedIn: true, isBreakActive: true, breakStartedAt: minutesAgo(5), accumulatedWorkSeconds: 3600 }, now);
  assert.equal(onBreak.totalWorkedSeconds, 3600);
  assert.equal(onBreak.breakTimeRemaining, 10 * 60);
  assert.equal(onBreak.totalBreakSeconds, 5 * 60);

  // A long break stops the countdown at 0 (it doesn't end the break by itself), but the real length still counts.
  const longBreak = clockTimings({ ...INITIAL_CLOCK_STATE, isClockedIn: true, isBreakActive: true, breakStartedAt: minutesAgo(20) }, now);
  assert.equal(longBreak.breakTimeRemaining, 0);
  assert.equal(longBreak.totalBreakSeconds, 20 * 60);
}

// ---------- time-off balances ----------
{
  const request = (type: TimeOffRequest['type'], businessDays: number, status: TimeOffRequest['status']): TimeOffRequest => ({
    id: `${type}-${status}-${businessDays}`,
    type,
    title: '',
    dates: '',
    duration: '',
    businessDays,
    status,
    submissionDate: '',
  });
  const balances = computeBalances([
    request('Vacation', 3, 'Approved'),
    request('Vacation', 2, 'Pending'),
    request('Vacation', 4, 'Rejected'),
    request('Sick', 1, 'Cancelled'),
    request('Personal', 9, 'Approved'),
  ]);
  assert.deepEqual(balances, { Vacation: 15, Sick: 10, Personal: 0 }, 'pending and approved count; denied/cancelled do not; never below 0');

  const form = { type: 'Vacation' as const, startDate: '2026-12-21', endDate: '2026-12-23', notes: '' };
  assert.equal(validateTimeOffForm(form, balances), null);
  assert.match(validateTimeOffForm({ ...form, startDate: '' }, balances)!, /start date and end date/);
  assert.match(validateTimeOffForm({ ...form, endDate: '2026-12-20' }, balances)!, /on or after the start date/);
  // Dec 19-20, 2026 is a weekend.
  assert.match(validateTimeOffForm({ ...form, startDate: '2026-12-19', endDate: '2026-12-20' }, balances)!, /at least one weekday/);
  assert.equal(validateTimeOffForm({ ...form, type: 'Sick', startDate: '2026-12-19', endDate: '2026-12-20' }, balances), null, 'sick days can fall on a weekend');
  assert.match(validateTimeOffForm({ ...form, type: 'Personal' }, balances)!, /only have 0 personal day/);
  assert.equal(validateTimeOffForm({ ...form, type: 'Bereavement' }, balances), null, 'no balance limit for bereavement');
}

console.log('Feature logic tests passed.');
