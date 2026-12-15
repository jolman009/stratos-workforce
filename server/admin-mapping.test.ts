import assert from 'node:assert/strict';
import { countBusinessDays, relativeTime, toClockState, toNotification, toShiftChangeRequest, toShiftSummary, toTimeOffRequest, type ClockStatus, type ServerShiftRequest, type ServerTimeOff } from '../src/api/admin';

// The admin server's status becomes the app's timer state, shifted onto this device's clock.
const serverNow = new Date(Date.now() - 5 * 60_000); // pretend the phone is 5 minutes fast
const iso = (msBeforeServerNow: number) => new Date(serverNow.getTime() - msBeforeServerNow).toISOString();

const off: ClockStatus = { state: 'OFF', serverTime: serverNow.toISOString(), clockedInAt: null, breakStartedAt: null, workedSeconds: 0, breakSeconds: 0, shift: null };
assert.equal(toClockState(off).isClockedIn, false);
assert.equal(toClockState(off).lastClockInAt, null);

const working = toClockState({ ...off, state: 'WORKING', clockedInAt: iso(60 * 60_000), workedSeconds: 3000, breakSeconds: 600 });
assert.equal(working.isClockedIn, true);
assert.equal(working.isBreakActive, false);
assert.equal(working.accumulatedWorkSeconds, 3000);
assert.equal(working.accumulatedBreakSeconds, 600);
assert.ok(working.lastResumedAt, 'timer runs while working');
// Clock-in time moved onto the phone's clock: about 60 minutes before the phone's "now".
const ago = (Date.now() - new Date(working.lastClockInAt!).getTime()) / 60_000;
assert.ok(Math.abs(ago - 60) < 1, `clock-in shown ${ago} min ago`);

const onBreak = toClockState({ ...off, state: 'ON_BREAK', clockedInAt: iso(60 * 60_000), breakStartedAt: iso(4 * 60_000), workedSeconds: 3360, breakSeconds: 240 });
assert.equal(onBreak.isBreakActive, true);
assert.equal(onBreak.lastResumedAt, null, 'work timer paused on a break');
assert.equal(onBreak.accumulatedBreakSeconds, 0, 'the running break is counted by the timer, not twice');
const breakAgo = (Date.now() - new Date(onBreak.breakStartedAt!).getTime()) / 60_000;
assert.ok(Math.abs(breakAgo - 4) < 1, `break started ${breakAgo} min ago`);

// ---------- time off ----------

assert.equal(countBusinessDays('2026-12-11', '2026-12-14'), 2, 'Fri to Mon is two weekdays');
assert.equal(countBusinessDays('2026-12-12', '2026-12-13'), 0, 'a weekend has none');

const NOW = Date.parse('2026-12-12T18:00:00Z');
const base: ServerTimeOff = {
  id: 't1',
  type: 'VACATION',
  status: 'PENDING',
  source: 'WORKER_APP',
  startDate: '2026-12-21',
  endDate: '2026-12-25',
  startUtc: '2026-12-21T06:00:00Z',
  notes: 'Family trip',
  createdAt: '2026-12-12T17:00:00Z',
  decidedAt: null,
  decidedBy: null,
  decisionNote: '',
};
const pending = toTimeOffRequest(base, NOW);
assert.equal(pending.status, 'Pending');
assert.equal(pending.type, 'Vacation');
assert.equal(pending.dates, 'Dec 21 - Dec 25, 2026');
assert.equal(pending.duration, '5 Days');
assert.equal(pending.businessDays, 5);
assert.equal(pending.canCancel, true);
assert.equal(pending.notes, 'Family trip');

const denied = toTimeOffRequest({ ...base, status: 'DENIED', decidedBy: 'Opal Owner', decisionNote: 'Short staffed' }, NOW);
assert.equal(denied.status, 'Rejected');
assert.equal(denied.approver, 'Opal Owner');
assert.equal(denied.decisionNote, 'Short staffed');
assert.equal(denied.canCancel, false);

assert.equal(toTimeOffRequest({ ...base, status: 'APPROVED' }, NOW).canCancel, true, 'approved and not started yet');
assert.equal(toTimeOffRequest({ ...base, status: 'APPROVED', startUtc: '2026-12-01T06:00:00Z' }, NOW).canCancel, false, 'already started');
const fromManager = toTimeOffRequest({ ...base, status: 'APPROVED', source: 'ADMIN', type: 'OTHER', startDate: '2026-12-22', endDate: '2026-12-22' }, NOW);
assert.equal(fromManager.canCancel, false, 'time off the manager added is theirs to change');
assert.equal(fromManager.title, 'Time off (added by your manager)');
assert.equal(fromManager.dates, 'Dec 22, 2026');
assert.equal(fromManager.duration, '1 Day');

// ---------- alerts ----------

assert.equal(relativeTime('2026-12-12T17:59:40Z', NOW), 'Just now');
assert.equal(relativeTime('2026-12-12T17:45:00Z', NOW), '15m ago');
assert.equal(relativeTime('2026-12-12T15:00:00Z', NOW), '3h ago');
assert.equal(relativeTime('2026-12-11T12:00:00Z', NOW), 'Yesterday');

const approvedAlert = toNotification({ id: 'a1', kind: 'TIME_OFF_APPROVED', title: 'Time off approved', body: 'Opal approved it.', read: false, createdAt: '2026-12-12T17:45:00Z' }, NOW);
assert.equal(approvedAlert.type, 'approval');
assert.equal(approvedAlert.unread, true);
assert.equal(approvedAlert.action?.targetScreen, 'time-off');
const shiftAlert = toNotification({ id: 'a2', kind: 'ASSIGNED', title: 'You have been scheduled', body: 'Day, Mon 8am.', read: true, createdAt: '2026-12-12T17:45:00Z' }, NOW);
assert.equal(shiftAlert.unread, false);
assert.equal(shiftAlert.action?.targetScreen, 'schedule');

console.log('Admin mapping tests passed.');

// ---------- dashboard greeting and next shift ----------
{
  const { greetingFor, nextShiftMessage } = await import('../src/api/admin');
  const chicago = 'America/Chicago';
  // 9 PM in Chicago is 3 AM UTC the next day: the greeting follows the worker's zone, not UTC.
  const ninePmCentral = Date.parse('2026-12-15T03:00:00Z');
  assert.equal(greetingFor(ninePmCentral, chicago), 'Good Evening');
  assert.equal(greetingFor(Date.parse('2026-12-15T15:00:00Z'), chicago), 'Good Morning'); // 9 AM
  assert.equal(greetingFor(Date.parse('2026-12-15T20:00:00Z'), chicago), 'Good Afternoon'); // 2 PM
  assert.equal(greetingFor(Date.parse('2026-12-15T09:00:00Z'), chicago), 'Good Evening'); // 3 AM

  const shift = (startUtc: string) => ({ id: 'a1', date: '', day: '', location: 'Warehouse', status: 'Upcoming' as const, startTime: '', endTime: '', break: '—', total: '', startUtc });
  assert.equal(nextShiftMessage(undefined, ninePmCentral, chicago), 'You have no upcoming shifts in the next two weeks.');
  // Tomorrow 7 AM Chicago = 13:00 UTC on Dec 15.
  assert.equal(nextShiftMessage(shift('2026-12-15T13:00:00Z'), ninePmCentral, chicago), 'Your next shift at Warehouse starts tomorrow at 07:00 AM.');
  // 10 PM tonight Chicago.
  assert.equal(nextShiftMessage(shift('2026-12-15T04:00:00Z'), ninePmCentral, chicago), 'Your next shift at Warehouse starts today at 10:00 PM.');
  // Later in the week.
  assert.equal(nextShiftMessage(shift('2026-12-18T15:30:00Z'), ninePmCentral, chicago), 'Your next shift at Warehouse starts on Friday, Dec 18 at 09:30 AM.');
  // Already running.
  assert.equal(nextShiftMessage(shift('2026-12-15T02:00:00Z'), ninePmCentral, chicago), 'Your shift at Warehouse started at 08:00 PM.');
}

// ---------- shift changes: pickups and swaps ----------
{
  const tz = 'America/Chicago';
  const ana = { id: 'w1', name: 'Ana Able' };
  const bo = { id: 'w2', name: 'Bo Baker' };
  const morning = { id: 's1', name: 'Morning', localDate: '2026-12-18', startUtc: '2026-12-18T13:00:00Z', endUtc: '2026-12-18T21:00:00Z' };
  const night = { id: 's2', name: 'Night', localDate: '2026-12-19', startUtc: '2026-12-20T03:00:00Z', endUtc: '2026-12-20T11:00:00Z' };
  const base: ServerShiftRequest = {
    id: 'r1',
    type: 'PICKUP',
    status: 'PENDING',
    requester: ana,
    shift: morning,
    coworker: null,
    note: '',
    decidedBy: null,
    decisionNote: '',
    direction: 'OUTGOING',
    canCancel: true,
    canRespond: false,
  };

  assert.deepEqual(toShiftSummary(morning, tz), { id: 's1', name: 'Morning', day: 'FRI', date: 'Dec 18', time: '07:00 AM - 03:00 PM', startUtc: morning.startUtc });
  // A night shift is shown on the local day it starts (9 PM Saturday in Chicago).
  assert.equal(toShiftSummary(night, tz).day, 'SAT');

  const pickup = toShiftChangeRequest(base, tz);
  assert.equal(pickup.title, 'Pick up Morning');
  assert.equal(pickup.status, 'Pending');
  assert.equal(pickup.gets?.id, 's1');
  assert.equal(pickup.gives, null);

  // Ana asks Bo: Ana gives her Night shift and gets Bo's Morning shift.
  const swap = { ...base, type: 'SWAP' as const, status: 'WAITING_FOR_COWORKER' as const, coworker: bo, giveShift: night };
  const sent = toShiftChangeRequest(swap, tz);
  assert.equal(sent.title, 'Swap with Bo Baker');
  assert.equal(sent.status, 'Waiting for coworker');
  assert.equal(sent.gives?.id, 's2');
  assert.equal(sent.gets?.id, 's1');

  // Bo sees the same request the other way round.
  const received = toShiftChangeRequest({ ...swap, direction: 'INCOMING', canCancel: false, canRespond: true }, tz);
  assert.equal(received.title, 'Ana Able wants to swap with you');
  assert.equal(received.direction, 'incoming');
  assert.equal(received.gives?.id, 's1');
  assert.equal(received.gets?.id, 's2');
  assert.equal(received.canRespond, true);

  // A swap whose own shift was removed meanwhile still shows.
  assert.equal(toShiftChangeRequest({ ...swap, giveShift: null }, tz).gives, null);

  // Alerts about open shifts, pickups and swaps open the Shift Changes screen.
  const alert = (kind: string) => toNotification({ id: 'x', kind, title: '', body: '', read: false, createdAt: '2026-12-12T17:45:00Z' }, NOW).action;
  assert.deepEqual(alert('OPEN'), { label: 'View Open Shifts', type: 'view', targetScreen: 'shift-changes' });
  assert.deepEqual(alert('SWAP_REQUEST'), { label: 'Answer Request', type: 'view', targetScreen: 'shift-changes' });
  assert.equal(alert('SWAP_DECLINED')?.targetScreen, 'shift-changes');
  assert.equal(alert('PICKUP_DENIED')?.targetScreen, 'shift-changes');
  assert.equal(alert('CALLOUT')?.targetScreen, 'schedule');
}

// ---------- time-off details (Phase 2 step 2) ----------
{
  const tz = 'America/Chicago';
  const shift = { id: 's1', name: 'Morning', localDate: '2026-12-22', startUtc: '2026-12-22T13:00:00Z', endUtc: '2026-12-22T21:00:00Z', assignmentId: 'a1' };
  const approved = toTimeOffRequest({ ...base, status: 'APPROVED', decidedAt: '2026-12-13T15:00:00Z', decidedBy: 'Opal Owner', shifts: [shift] }, NOW, tz);
  assert.equal(approved.source, 'app');
  assert.equal(approved.submittedAt, base.createdAt);
  assert.equal(approved.decidedAt, '2026-12-13T15:00:00Z');
  assert.equal(approved.cancelledAt, undefined);
  assert.deepEqual(approved.scheduledShifts, [{ id: 's1', name: 'Morning', day: 'TUE', date: 'Dec 22', time: '07:00 AM - 03:00 PM', startUtc: shift.startUtc, assignmentId: 'a1' }]);

  const cancelled = toTimeOffRequest({ ...base, status: 'CANCELLED', cancelledAt: '2026-12-14T10:00:00Z' }, NOW, tz);
  assert.equal(cancelled.cancelledAt, '2026-12-14T10:00:00Z');
  assert.deepEqual(cancelled.scheduledShifts, [], 'no shifts listed when the server sends none (create/cancel replies)');
  assert.equal(toTimeOffRequest({ ...base, source: 'ADMIN' }, NOW).source, 'manager');

  // A time-off decision alert opens that exact request.
  const decision = toNotification({ id: 'a9', kind: 'TIME_OFF_DENIED', timeOffId: 't1', title: '', body: '', read: false, createdAt: '2026-12-12T17:45:00Z' }, NOW);
  assert.deepEqual(decision.action, { label: 'View Request', type: 'view', targetScreen: 'time-off-detail', targetId: 't1' });
}

// ---------- clock history ----------
{
  const { toClockSession } = await import('../src/api/admin');
  const full = toClockSession({
    id: 'p1',
    shift: { name: 'Morning', localDate: '2026-12-14', startUtc: '2026-12-14T14:00:00Z', endUtc: '2026-12-14T22:00:00Z' },
    clockInAt: '2026-12-14T14:12:00Z',
    clockOutAt: '2026-12-14T21:50:00Z',
    open: false,
    onBreak: false,
    workedMinutes: 428,
    breakMinutes: 30,
    breaks: [{ startAt: '2026-12-14T17:00:00Z', endAt: '2026-12-14T17:30:00Z', minutes: 30 }],
    lateMinutes: 12,
    leftEarlyMinutes: 10,
    punches: [
      { id: 'p1', type: 'CLOCK_IN', atUtc: '2026-12-14T14:12:00Z' },
      { id: 'p2', type: 'SOMETHING_NEW', atUtc: '2026-12-14T15:00:00Z' },
    ],
  });
  assert.equal(full.id, 'p1');
  assert.equal(full.breaks.length, 1);
  assert.deepEqual(full.shift, { name: 'Morning', startUtc: '2026-12-14T14:00:00Z', endUtc: '2026-12-14T22:00:00Z' });
  assert.deepEqual(full.punches.map((p) => p.type), ['CLOCK_IN'], 'unknown punch types are skipped');

  // An older admin server sends no id, breaks or punches: the app still works.
  const old = toClockSession({ shift: null, clockInAt: '2026-12-14T14:00:00Z', clockOutAt: null, open: true, workedMinutes: 5, breakMinutes: 0, lateMinutes: null, leftEarlyMinutes: null });
  assert.equal(old.id, '2026-12-14T14:00:00Z');
  assert.deepEqual(old.breaks, []);
  assert.equal(old.onBreak, false);
  console.log('Clock history mapping tests passed.');
}

// ---------- alerts: categories and deep links (Phase 2 step 4) ----------
{
  const { alertCategory, toNotification } = await import('../src/api/admin');
  const at = '2026-12-12T17:45:00Z';
  const alert = (kind: string, extra: Record<string, string | null> = {}) => toNotification({ id: kind, kind, title: kind, body: '', read: false, createdAt: at, ...extra });

  assert.equal(alertCategory('ASSIGNED'), 'schedule');
  assert.equal(alertCategory('SWAP_REQUEST'), 'shift-changes');
  assert.equal(alertCategory('OPEN'), 'shift-changes');
  assert.equal(alertCategory('TIME_OFF_DENIED'), 'time-off');

  const assigned = alert('ASSIGNED', { shiftId: 'sh1' });
  assert.equal(assigned.category, 'schedule');
  assert.deepEqual(assigned.action, { label: 'View Shift', type: 'open', targetScreen: 'schedule', targetId: 'sh1' });
  // The worker no longer has a removed or called-out shift: open the schedule, not a shift.
  assert.equal(alert('UNASSIGNED', { shiftId: 'sh1' }).action?.targetId, undefined);
  assert.equal(alert('CALLOUT', { shiftId: 'sh1' }).action?.targetId, undefined);
  assert.equal(alert('CHANGED').action?.label, 'View Schedule', 'no shift id: the whole schedule');

  const swap = alert('SWAP_REQUEST', { shiftId: 'sh2' });
  assert.deepEqual(swap.action, { label: 'Answer Request', type: 'view', targetScreen: 'shift-changes', targetId: 'sh2' });
  assert.equal(alert('OPEN', { shiftId: 'sh3' }).action?.label, 'View Open Shift');

  const timeOff = alert('TIME_OFF_APPROVED', { timeOffId: 't1' });
  assert.equal(timeOff.category, 'time-off');
  assert.equal(timeOff.action?.targetId, 't1');
  console.log('Alert deep link mapping tests passed.');
}

// ---------- clock-in fixes by a manager (Phase 3 step 1) ----------
{
  const { toClockSession, toNotification } = await import('../src/api/admin');
  const base = { clockInAt: '2026-12-14T14:00:00Z', clockOutAt: '2026-12-14T22:00:00Z', open: false, workedMinutes: 480, breakMinutes: 0, shift: null, lateMinutes: null, leftEarlyMinutes: null };
  assert.deepEqual(toClockSession({ ...base, id: 'p1', edit: { at: '2026-12-15T10:00:00Z', by: 'Olive Owner', reason: 'Forgot to clock out' } }).edit, {
    at: '2026-12-15T10:00:00Z',
    by: 'Olive Owner',
    reason: 'Forgot to clock out',
  });
  assert.equal(toClockSession({ ...base, id: 'p2' }).edit, null, 'older servers send no edit');

  const alert = (kind: string, punchId: string | null) => toNotification({ id: kind, kind, title: '', body: '', read: false, createdAt: '2026-12-15T10:00:00Z', punchId });
  assert.deepEqual(alert('PUNCH_FIXED', 'p1').action, { label: 'View Clock-in', type: 'view', targetScreen: 'clock-session', targetId: 'p1' });
  assert.equal(alert('PUNCH_ADDED', 'p9').action?.targetId, 'p9');
  assert.deepEqual(alert('PUNCH_REMOVED', null).action, { label: 'View Clock History', type: 'view', targetScreen: 'history' });
  assert.equal(alert('PUNCH_FIXED', 'p1').category, 'schedule');
  console.log('Clock-in fix mapping tests passed.');
}
