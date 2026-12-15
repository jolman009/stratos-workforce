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

// ---------- time-off filters and details (Phase 2 step 2) ----------
{
  const { filterRequests } = await import('../src/features/time-off/useTimeOff');
  const { balanceEffect, requestHistory } = await import('../src/features/time-off/TimeOffDetailScreen');
  const make = (status: TimeOffRequest['status'], extra: Partial<TimeOffRequest> = {}): TimeOffRequest => ({
    id: status,
    type: 'Vacation',
    title: 'Vacation Request',
    dates: '',
    duration: '3 Days',
    businessDays: 3,
    status,
    submissionDate: '2026-12-12',
    submittedAt: '2026-12-12T17:00:00Z',
    ...extra,
  });
  const list = [make('Pending'), make('Approved'), make('Approved', { id: 'a2' }), make('Rejected'), make('Cancelled')];
  const all = filterRequests(list, 'All');
  assert.equal(all.shown.length, 5);
  assert.deepEqual(all.counts, { All: 5, Pending: 1, Approved: 2, Rejected: 1, Cancelled: 1 });
  assert.deepEqual(filterRequests(list, 'Approved').shown.map((r) => r.id), ['Approved', 'a2']);

  const balances = { Vacation: 12, Sick: 10, Personal: 5 };
  assert.equal(balanceEffect(make('Pending'), balances), 'Holds 3 weekdays of your vacation balance. 12 days left.');
  assert.equal(balanceEffect(make('Approved'), balances), 'Uses 3 weekdays of your vacation balance. 12 days left.');
  assert.equal(balanceEffect(make('Rejected'), balances), 'This doesn’t count against your balance.');
  assert.equal(balanceEffect(make('Pending', { type: 'Bereavement', businessDays: 1 }), balances), '1 weekday. Bereavement leave doesn’t use a balance.');

  const tz = 'America/Chicago';
  const titles = (r: TimeOffRequest) => requestHistory(r, tz).map((s) => s.title);
  assert.deepEqual(titles(make('Pending')), ['You asked for it', 'Waiting for your manager']);
  assert.deepEqual(titles(make('Approved', { approver: 'Opal', decidedAt: '2026-12-13T15:00:00Z' })), ['You asked for it', 'Approved by Opal']);
  assert.deepEqual(titles(make('Rejected', { approver: 'Opal' })), ['You asked for it', 'Denied by Opal']);
  assert.deepEqual(titles(make('Cancelled', { approver: 'Opal', decidedAt: '2026-12-13T15:00:00Z' })), ['You asked for it', 'Approved by Opal', 'You cancelled it']);
  assert.deepEqual(titles(make('Approved', { source: 'manager' })), ['Added by your manager']);
  // Times are shown in the business's time zone: 17:00 UTC is 11:00 AM in Chicago.
  assert.equal(requestHistory(make('Pending'), tz)[0].when, 'Dec 12, 2026 at 11:00 AM');
  console.log('Time-off detail tests passed.');
}
