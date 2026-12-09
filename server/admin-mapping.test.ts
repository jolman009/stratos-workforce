import assert from 'node:assert/strict';
import { toClockState, type ClockStatus } from '../src/api/admin';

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

console.log('Admin mapping tests passed.');
