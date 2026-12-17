import assert from 'node:assert/strict';
import { INITIAL_CLOCK_STATE } from '../src/appState';
import { clockTimings } from '../src/features/clock/useClock';
import { balanceFor, leftText, validateTimeOffForm } from '../src/features/time-off/useTimeOff';
import { countLeaveDays, toTimeOffData } from '../src/api/admin';
import type { ClockSession, TimeOffRequest } from '../src/types';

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
  // Only the dates can stop a request; the business's rules are warnings.
  const form = { type: 'Vacation' as const, startDate: '2026-12-21', endDate: '2026-12-23', notes: '' };
  assert.equal(validateTimeOffForm(form), null);
  assert.match(validateTimeOffForm({ ...form, startDate: '' })!, /start date and end date/);
  assert.match(validateTimeOffForm({ ...form, endDate: '2026-12-20' })!, /on or after the start date/);
  assert.equal(validateTimeOffForm({ ...form, startDate: '2026-12-19', endDate: '2026-12-20' }), null, 'a weekend is fine');

  // Days counted the business's way. Dec 19-20, 2026 is a weekend.
  assert.equal(countLeaveDays('2026-12-19', '2026-12-25', 'all'), 7);
  assert.equal(countLeaveDays('2026-12-19', '2026-12-25', 'weekdays'), 5);
  assert.equal(countLeaveDays('2026-12-19', '2026-12-20', 'weekdays'), 0);

  // The server's rules and balances, with this app's names.
  const data = toTimeOffData({
    requests: [],
    rules: {
      allowances: { VACATION: 10, SICK: null, PERSONAL: 3, BEREAVEMENT: null, OTHER: null },
      noticeDays: { VACATION: 14, SICK: 0, PERSONAL: 2, BEREAVEMENT: 0, OTHER: 0 },
      countDays: 'weekdays',
      blackouts: [{ start: '2026-12-20', end: '2026-12-31', label: 'Holiday rush' }],
    },
    year: 2026,
    balances: [
      { type: 'VACATION', allowance: 10, used: 7, pending: 5, left: -2 },
      { type: 'SICK', allowance: null, used: 1, pending: 0, left: null },
      { type: 'PERSONAL', allowance: 3, used: 1, pending: 0, left: 2 },
    ],
  });
  assert.equal(data.rules.noticeDays.Vacation, 14);
  assert.equal(data.rules.allowances.Sick, null);
  assert.equal(data.rules.countDays, 'weekdays');
  assert.equal(data.year, 2026);
  assert.equal(leftText(balanceFor(data.balances, 'Vacation')), '2 days over');
  assert.equal(leftText(balanceFor(data.balances, 'Personal')), '2 days left');
  assert.equal(balanceFor(data.balances, 'Sick'), null, 'no limit means no balance');
  assert.equal(leftText(balanceFor(data.balances, 'Sick')), 'No limit');
  // An older server without rules: no limits at all.
  const old = toTimeOffData({ requests: [] });
  assert.deepEqual(old.balances, []);
  assert.equal(old.rules.allowances.Vacation, null);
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

  const balances = [
    { type: 'Vacation' as const, allowance: 15, used: 0, pending: 3, left: 12 },
    { type: 'Sick' as const, allowance: null, used: 0, pending: 0, left: null },
  ];
  assert.equal(balanceEffect(make('Pending'), balances, 'weekdays'), 'Holds 3 weekdays of your vacation balance. 12 days left this year.');
  assert.equal(balanceEffect(make('Approved'), balances, 'weekdays'), 'Uses 3 weekdays of your vacation balance. 12 days left this year.');
  // Counted as every day: Fri Dec 18 to Mon Dec 21 is 4 days.
  assert.equal(balanceEffect(make('Approved', { startDate: '2026-12-18', endDate: '2026-12-21' }), balances, 'all'), 'Uses 4 days of your vacation balance. 12 days left this year.');
  assert.equal(balanceEffect(make('Rejected'), balances), 'This doesn’t count against your balance.');
  assert.equal(balanceEffect(make('Pending', { type: 'Sick', businessDays: 1 }), balances, 'weekdays'), '1 weekday. Sick leave has no yearly limit.');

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

// ---------- clock history (Phase 2 step 3) ----------
{
  const { arrivalLabel, departureLabel, formatDuration, formatHours, groupByWeek, mergeSessions, sessionTimeline } = await import('../src/features/clock-history/useClockHistory');
  const tz = 'America/Chicago';
  const session = (id: string, clockInAt: string, extra: Partial<ClockSession> = {}): ClockSession => ({
    id,
    clockInAt,
    clockOutAt: null,
    open: false,
    onBreak: false,
    workedMinutes: 0,
    breakMinutes: 0,
    breaks: [],
    shift: null,
    lateMinutes: null,
    leftEarlyMinutes: null,
    edit: null,
    punches: [],
    ...extra,
  });

  assert.equal(formatDuration(65), '1h 05m');
  assert.equal(formatDuration(45), '45m');
  assert.equal(formatHours(450), '7.5 hrs');

  // Within 5 minutes is on time; otherwise late or early. No shift: nothing to compare.
  assert.deepEqual(arrivalLabel({ lateMinutes: 3 }), { text: 'On time', tone: 'ok' });
  assert.deepEqual(arrivalLabel({ lateMinutes: 12 }), { text: '12 min late', tone: 'late' });
  assert.deepEqual(arrivalLabel({ lateMinutes: -8 }), { text: '8 min early', tone: 'early' });
  assert.equal(arrivalLabel({ lateMinutes: null }), null);
  assert.deepEqual(departureLabel({ leftEarlyMinutes: 10 }), { text: 'Left 10 min early', tone: 'late' });
  assert.deepEqual(departureLabel({ leftEarlyMinutes: -15 }), { text: 'Stayed 15 min over', tone: 'early' });

  // Weeks follow the business: Sunday weeks put Sat Dec 12 and Sun Dec 13 in different weeks (Chicago time).
  const now = Date.parse('2026-12-15T18:00:00Z'); // Tue Dec 15
  const list = [
    session('sat', '2026-12-13T02:00:00Z', { workedMinutes: 480 }), // Sat Dec 12, 8 PM Chicago
    session('sun', '2026-12-13T15:00:00Z', { workedMinutes: 300 }), // Sun Dec 13
    session('tue', '2026-12-15T14:00:00Z', { workedMinutes: 240 }),
    session('old', '2026-11-20T15:00:00Z', { workedMinutes: 60 }),
  ];
  const sunday = groupByWeek(list, tz, 7, now);
  assert.deepEqual(sunday.map((w) => [w.label, w.workedMinutes, w.sessions.map((s) => s.id)]), [
    ['This week', 540, ['tue', 'sun']],
    ['Last week', 480, ['sat']],
    ['Week of Nov 15', 60, ['old']],
  ]);
  // Monday weeks put Saturday and Sunday together, in last week.
  const monday = groupByWeek(list, tz, 1, now);
  assert.deepEqual(monday.map((w) => [w.label, w.sessions.map((s) => s.id)]), [
    ['This week', ['tue']],
    ['Last week', ['sun', 'sat']],
    ['Week of Nov 16', ['old']],
  ]);

  // Timeline: in (late), two breaks, out (early).
  const done = session('d', '2026-12-14T14:12:00Z', {
    clockOutAt: '2026-12-14T21:50:00Z',
    breaks: [
      { startAt: '2026-12-14T17:00:00Z', endAt: '2026-12-14T17:30:00Z', minutes: 30 },
      { startAt: '2026-12-14T19:00:00Z', endAt: '2026-12-14T19:10:00Z', minutes: 10 },
    ],
    shift: { name: 'Morning', startUtc: '2026-12-14T14:00:00Z', endUtc: '2026-12-14T22:00:00Z' },
    lateMinutes: 12,
    leftEarlyMinutes: 10,
  });
  assert.deepEqual(
    sessionTimeline(done, tz).map((s) => `${s.title} | ${s.time} | ${s.detail ?? ''}`),
    ['Clocked in | 8:12 AM | 12 min late', 'Break 1 | 11:00 AM – 11:30 AM | 30m', 'Break 2 | 1:00 PM – 1:10 PM | 10m', 'Clocked out | 3:50 PM | Left 10 min early'],
  );
  // Still on a break: the break is open and so is the session.
  const live = session('l', '2026-12-15T14:00:00Z', { open: true, onBreak: true, breaks: [{ startAt: '2026-12-15T17:00:00Z', endAt: null, minutes: 7 }] });
  assert.deepEqual(sessionTimeline(live, tz).map((s) => s.title), ['Clocked in', 'Break (still on it)', 'On a break now']);

  // Loading an older page keeps one copy of each session, newest first.
  const merged = mergeSessions([list[2], list[1]], [list[1], list[3]]);
  assert.deepEqual(merged.map((s) => s.id), ['tue', 'sun', 'old']);
  console.log('Clock history tests passed.');
}

// ---------- alert filters and deep links (Phase 2 step 4) ----------
{
  const { categoryOf, emptyMessage, filterAlerts, unreadByFilter } = await import('../src/features/notifications/alertFilters');
  const { findShiftChangeFocus } = await import('../src/features/shift-changes/useShiftChanges');
  type N = import('../src/types').Notification;
  const n = (id: string, category: N['category'], unread: boolean): N => ({ id, category, type: 'update', title: id, message: '', time: 'Just now', unread });
  const list = [n('s1', 'schedule', true), n('s2', 'schedule', false), n('c1', 'shift-changes', true), n('t1', 'time-off', false)];

  assert.deepEqual(filterAlerts(list, 'all').map((a) => a.id), ['s1', 's2', 'c1', 't1']);
  assert.deepEqual(filterAlerts(list, 'unread').map((a) => a.id), ['s1', 'c1']);
  assert.deepEqual(filterAlerts(list, 'schedule').map((a) => a.id), ['s1', 's2']);
  assert.deepEqual(filterAlerts(list, 'time-off').map((a) => a.id), ['t1']);
  assert.deepEqual(unreadByFilter(list), { all: 2, unread: 2, schedule: 1, 'shift-changes': 1, 'time-off': 0 });
  assert.match(emptyMessage('unread'), /caught up/);

  // Alerts without a category (old local ones) go by the screen they open.
  const legacy: N = { id: 'x', type: 'update', title: '', message: '', time: '', unread: false, action: { label: 'View', type: 'view', targetScreen: 'time-off-detail' } };
  assert.equal(categoryOf(legacy), 'time-off');
  assert.equal(categoryOf({ ...legacy, action: undefined }), 'schedule');

  // Which request an alert's shift points to on Shift Changes.
  const shift = (id: string) => ({ id, name: 'Day', day: 'MON', date: 'Dec 21', time: '07:00 AM - 03:00 PM', startUtc: '2026-12-21T13:00:00Z' });
  type R = import('../src/types').ShiftChangeRequest;
  const req = (id: string, status: R['status'], gets: string | null, gives: string | null, canRespond = false): R => ({
    id, type: gives ? 'Swap' : 'Pickup', status, direction: canRespond ? 'incoming' : 'outgoing', title: id,
    gets: gets ? shift(gets) : null, gives: gives ? shift(gives) : null, canCancel: false, canRespond,
  });
  const requests = [req('old', 'Denied', 'sh1', null), req('live', 'Pending', 'sh1', null), req('swap', 'Waiting for coworker', 'sh9', 'sh2', true)];
  const openShifts = [{ ...shift('sh5'), spotsOpen: 1, myRequestId: null }];
  assert.deepEqual(findShiftChangeFocus(requests, openShifts, 'sh1'), { kind: 'request', id: 'live' }, 'a request still in progress beats a decided one');
  assert.deepEqual(findShiftChangeFocus(requests, openShifts, 'sh2'), { kind: 'request', id: 'swap' }, 'matches the shift I would give, too');
  assert.deepEqual(findShiftChangeFocus(requests, openShifts, 'sh5'), { kind: 'open-shift', id: 'sh5' });
  assert.equal(findShiftChangeFocus(requests, openShifts, 'gone'), null);
  assert.equal(findShiftChangeFocus(requests, openShifts, null), null);
  console.log('Alert filter and deep link tests passed.');
}

// ---------- search, filter and sort (Phase 2 step 5) ----------
{
  const { matchesQuery } = await import('../src/lib/search');
  assert.equal(matchesQuery(['Front desk', 'Dec 17'], ''), true, 'empty search matches all');
  assert.equal(matchesQuery(['Front desk', 'Dec 17'], 'front  DEC'), true, 'every word, any order, any case');
  assert.equal(matchesQuery(['Front desk', 'Dec 17'], 'front night'), false);

  const { applyShiftView, DEFAULT_SHIFT_VIEW, isShiftViewChanged, shiftPlaces } = await import('../src/features/schedule/scheduleFilters');
  type S = import('../src/types').Shift;
  const tz = 'America/Chicago';
  const now = Date.parse('2026-12-15T18:00:00Z'); // Tue Dec 15, noon in Chicago
  const shift = (id: string, location: string, startUtc: string, hours: number, status: S['status'] = 'Upcoming'): S => ({
    id, location, startUtc, endUtc: new Date(Date.parse(startUtc) + hours * 3_600_000).toISOString(),
    date: '', day: '', status, startTime: '', endTime: '', break: '', total: '',
  });
  const shifts = [
    shift('a', 'Front desk', '2026-12-15T14:00:00Z', 8, 'In Progress'), // today
    shift('b', 'Night', '2026-12-17T01:00:00Z', 10), // Wed evening in Chicago
    shift('c', 'Front desk', '2026-12-25T14:00:00Z', 6), // 10 days out
  ];
  const ids = (list: S[]) => list.map((s) => s.id);
  const view = (v: Partial<typeof DEFAULT_SHIFT_VIEW>) => ({ ...DEFAULT_SHIFT_VIEW, ...v });

  assert.deepEqual(ids(applyShiftView(shifts, DEFAULT_SHIFT_VIEW, tz, now)), ['a', 'b', 'c']);
  assert.deepEqual(ids(applyShiftView(shifts, view({ when: 'today' }), tz, now)), ['a']);
  assert.deepEqual(ids(applyShiftView(shifts, view({ when: 'week' }), tz, now)), ['a', 'b']);
  assert.deepEqual(ids(applyShiftView(shifts, view({ place: 'Front desk' }), tz, now)), ['a', 'c']);
  assert.deepEqual(ids(applyShiftView(shifts, view({ query: 'wednesday' }), tz, now)), ['b'], 'search by weekday in the business time zone');
  assert.deepEqual(ids(applyShiftView(shifts, view({ query: 'december 25' }), tz, now)), ['c']);
  assert.deepEqual(ids(applyShiftView(shifts, view({ sort: 'latest' }), tz, now)), ['c', 'b', 'a']);
  assert.deepEqual(ids(applyShiftView(shifts, view({ sort: 'longest' }), tz, now)), ['b', 'a', 'c']);
  assert.deepEqual(shiftPlaces(shifts), ['Front desk', 'Night']);
  assert.equal(isShiftViewChanged(DEFAULT_SHIFT_VIEW), false);
  assert.equal(isShiftViewChanged(view({ query: '  ' })), false, 'spaces alone are not a search');
  assert.equal(isShiftViewChanged(view({ sort: 'longest' })), true);

  const { applySessionView, countSessions, DEFAULT_SESSION_VIEW } = await import('../src/features/clock-history/useClockHistory');
  type C = import('../src/types').ClockSession;
  const session = (id: string, clockInAt: string, workedMinutes: number, extra: Partial<C> = {}): C => ({
    id, clockInAt, clockOutAt: clockInAt, open: false, onBreak: false, workedMinutes, breakMinutes: 0, breaks: [],
    shift: { name: 'Front desk', startUtc: clockInAt, endUtc: clockInAt }, lateMinutes: 0, leftEarlyMinutes: 0, edit: null, punches: [], ...extra,
  });
  const sessions = [
    session('mon', '2026-12-14T14:00:00Z', 480, { lateMinutes: 12 }),
    session('sun', '2026-12-13T14:00:00Z', 300, { breakMinutes: 30, leftEarlyMinutes: 20 }),
    session('wed', '2026-12-09T14:00:00Z', 600, { shift: null, lateMinutes: null, leftEarlyMinutes: null }),
    session('ontime', '2026-12-08T14:00:00Z', 200, { lateMinutes: 4 }),
  ];
  const sv = (v: Partial<typeof DEFAULT_SESSION_VIEW>) => ({ ...DEFAULT_SESSION_VIEW, ...v });
  assert.deepEqual(applySessionView(sessions, sv({ filter: 'late' }), tz).map((s) => s.id), ['mon'], 'within the 5-minute grace is not late');
  assert.deepEqual(applySessionView(sessions, sv({ filter: 'left-early' }), tz).map((s) => s.id), ['sun']);
  assert.deepEqual(applySessionView(sessions, sv({ filter: 'breaks' }), tz).map((s) => s.id), ['sun']);
  assert.deepEqual(applySessionView(sessions, sv({ filter: 'unscheduled' }), tz).map((s) => s.id), ['wed']);
  assert.deepEqual(applySessionView(sessions, sv({ query: 'unscheduled' }), tz).map((s) => s.id), ['wed'], 'search finds clock-ins without a shift');
  assert.deepEqual(applySessionView(sessions, sv({ query: 'sunday' }), tz).map((s) => s.id), ['sun']);
  assert.deepEqual(applySessionView(sessions, sv({ sort: 'oldest' }), tz).map((s) => s.id), ['ontime', 'wed', 'sun', 'mon']);
  assert.deepEqual(applySessionView(sessions, sv({ sort: 'longest' }), tz).map((s) => s.id), ['wed', 'mon', 'sun', 'ontime']);
  assert.deepEqual(countSessions(sessions), { all: 4, late: 1, 'left-early': 1, breaks: 1, unscheduled: 1 });
  console.log('Search, filter and sort tests passed.');
}
