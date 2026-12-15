import { useCallback, useState } from 'react';
import {
  callOut as sendCallOut,
  cancelShiftChange,
  fetchOpenShifts,
  fetchShiftChangeRequests,
  fetchSwapOptions,
  requestPickup,
  requestSwap,
  respondToSwap,
} from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { OpenShift, Shift, ShiftChangeRequest, ShiftChangeStatus, SwapOption } from '../../types';

interface UseShiftChangesOptions {
  feedback: Pick<Feedback, 'showError' | 'showNotice' | 'clearError'>;
  /** The business's time zone, so times match what the manager sees. */
  tz: string | undefined;
  /** Called after something that changes my schedule (a call-out), to reload my shifts. */
  onScheduleChanged?: () => unknown;
}

/**
 * Pickups, swaps and call-outs. They're kept in the admin dashboard: pickups and swaps wait
 * for a manager's OK (a swap first waits for the coworker to accept); call-outs count at once.
 */
export function useShiftChanges({ feedback, tz, onScheduleChanged }: UseShiftChangesOptions) {
  const { showError, showNotice, clearError } = feedback;
  const [openShifts, setOpenShifts] = useState<OpenShift[]>([]);
  const [requests, setRequests] = useState<ShiftChangeRequest[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(
    async (zone = tz) => {
      if (!zone) return;
      try {
        const [open, mine] = await Promise.all([fetchOpenShifts(zone), fetchShiftChangeRequests(zone)]);
        setOpenShifts(open);
        setRequests(mine);
      } catch (error) {
        showError('Could not load open shifts and requests.', error);
      }
    },
    [tz, showError],
  );

  /** Run one action, show the result, and reload. Returns true if it worked. */
  const run = async (id: string, action: () => Promise<unknown>, done: string, failed: string) => {
    clearError();
    setBusyId(id);
    try {
      await action();
      showNotice(done);
      await refresh();
      return true;
    } catch (error) {
      showError(failed, error);
      await refresh();
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const pickUp = (shift: OpenShift) =>
    run(shift.id, () => requestPickup(shift.id), `Asked to pick up ${shift.name} on ${shift.day} ${shift.date}. Your manager will decide.`, 'Could not send the pickup request.');

  const cancel = (request: ShiftChangeRequest) => run(request.id, () => cancelShiftChange(request.id), 'Request withdrawn.', 'Could not withdraw the request.');

  const respond = (request: ShiftChangeRequest, accept: boolean) =>
    run(
      request.id,
      () => respondToSwap(request.id, accept),
      accept ? 'Swap accepted. Your manager still needs to approve it.' : 'Swap declined.',
      'Could not answer the swap request.',
    );

  const loadSwapOptions = async (shift: Shift): Promise<SwapOption[]> => {
    if (!tz) return [];
    try {
      return await fetchSwapOptions(shift.id, tz);
    } catch (error) {
      showError('Could not load coworkers’ shifts.', error);
      return [];
    }
  };

  const askSwap = (shift: Shift, option: SwapOption, note: string) =>
    run(
      shift.id,
      () => requestSwap(shift.id, option.assignmentId, note.trim()),
      `Swap request sent to ${option.coworker}. They need to accept, then your manager approves.`,
      'Could not send the swap request.',
    );

  const callOut = async (shift: Shift, reason: string) => {
    const ok = await run(shift.id, () => sendCallOut(shift.id, reason.trim()), `You called out of ${shift.location} on ${shift.day} ${shift.date}. Your manager has been told.`, 'Could not call out.');
    if (ok) await onScheduleChanged?.();
    return ok;
  };

  const reset = () => {
    setOpenShifts([]);
    setRequests([]);
  };

  /** Swap requests from coworkers that are waiting for my answer. */
  const needsAnswer = requests.filter((r) => r.canRespond).length;

  return { openShifts, requests, needsAnswer, busyId, refresh, pickUp, cancel, respond, loadSwapOptions, askSwap, callOut, reset };
}

export type ShiftChangesController = ReturnType<typeof useShiftChanges>;

/** What an alert about a shift points to on the Shift Changes screen. */
export type ShiftChangeFocus = { kind: 'request'; id: string } | { kind: 'open-shift'; id: string } | null;

const STILL_OPEN: ShiftChangeStatus[] = ['Waiting for coworker', 'Pending'];

/**
 * Find the request (or open shift) an alert's shift is about: a swap waiting for my answer first,
 * then one still in progress, then any request with that shift, then the open shift itself.
 */
export function findShiftChangeFocus(requests: ShiftChangeRequest[], openShifts: OpenShift[], shiftId: string | null | undefined): ShiftChangeFocus {
  if (!shiftId) return null;
  const withShift = requests.filter((r) => r.gets?.id === shiftId || r.gives?.id === shiftId);
  const request = withShift.find((r) => r.canRespond) ?? withShift.find((r) => STILL_OPEN.includes(r.status)) ?? withShift[0];
  if (request) return { kind: 'request', id: request.id };
  const open = openShifts.find((s) => s.id === shiftId);
  return open ? { kind: 'open-shift', id: open.id } : null;
}
