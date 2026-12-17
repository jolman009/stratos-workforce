import { FormEvent, useCallback, useEffect, useState } from 'react';
import { DEFAULT_TIME_OFF_FORM } from '../../appState';
import { cancelTimeOff, checkTimeOff, fetchTimeOff, requestTimeOff, type LeaveBalance, type TimeOffRules } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { LeaveType, TimeOffFormState, TimeOffRequest } from '../../types';

/** No limits, until the business's rules load. */
export const NO_TIME_OFF_RULES: TimeOffRules = {
  allowances: { Vacation: null, Sick: null, Personal: null, Bereavement: null, Other: null },
  noticeDays: { Vacation: 0, Sick: 0, Personal: 0, Bereavement: 0, Other: 0 },
  countDays: 'all',
  blackouts: [],
};

/** The balance for one leave type, or null when the business sets no limit for it. */
export function balanceFor(balances: LeaveBalance[], type: LeaveType): LeaveBalance | null {
  const b = balances.find((x) => x.type === type);
  return b && b.allowance != null ? b : null;
}

/** "3 days left", "1 day over" or "No limit". */
export function leftText(b: LeaveBalance | null) {
  if (!b || b.left == null) return 'No limit';
  const n = Math.abs(b.left);
  return `${n} day${n === 1 ? '' : 's'} ${b.left < 0 ? 'over' : 'left'}`;
}

/**
 * Checks the form before it's sent. Returns a message for the worker, or null if it's fine.
 * Only the dates can stop a request: the business's rules (days left, notice, no-time-off
 * dates) are warnings the worker and the manager see, and the manager decides.
 */
export function validateTimeOffForm(form: TimeOffFormState): string | null {
  if (!form.startDate || !form.endDate) return 'Choose a start date and end date before submitting.';
  if (form.endDate < form.startDate) return 'The end date needs to be on or after the start date.';
  return null;
}

interface UseTimeOffOptions {
  feedback: Pick<Feedback, 'showError' | 'showNotice' | 'clearError'>;
  /** Called after a request is sent, e.g. to show the "Request Submitted" screen. */
  onSubmitted?: (request: TimeOffRequest) => void;
  /** The business's time zone, for the times of shifts during time off. */
  tz?: string;
}

/** The status filters on the Time Off screen. */
export const TIME_OFF_FILTERS = ['All', 'Pending', 'Approved', 'Rejected', 'Cancelled'] as const;
export type TimeOffFilter = (typeof TIME_OFF_FILTERS)[number];

/** Requests matching a filter, and how many there are for each filter (for the chips). */
export function filterRequests(requests: TimeOffRequest[], filter: TimeOffFilter) {
  const counts = Object.fromEntries(TIME_OFF_FILTERS.map((f) => [f, f === 'All' ? requests.length : requests.filter((r) => r.status === f).length])) as Record<
    TimeOffFilter,
    number
  >;
  return { shown: filter === 'All' ? requests : requests.filter((r) => r.status === filter), counts };
}

/** Time-off requests. They go to the admin dashboard and stay Pending until a manager decides. */
export function useTimeOff({ feedback, onSubmitted, tz }: UseTimeOffOptions) {
  const { showError, showNotice, clearError } = feedback;
  const [requests, setRequests] = useState<TimeOffRequest[]>([]);
  const [form, setForm] = useState<TimeOffFormState>(DEFAULT_TIME_OFF_FORM);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastSubmittedId, setLastSubmittedId] = useState<string | null>(null);
  /** The request open on the detail screen. */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<TimeOffFilter>('All');
  const [balances, setBalances] = useState<LeaveBalance[]>([]);
  const [rules, setRules] = useState<TimeOffRules>(NO_TIME_OFF_RULES);
  const [year, setYear] = useState(() => new Date().getFullYear());
  /** What the request on the form would break, checked with the server as the worker types. */
  const [formWarnings, setFormWarnings] = useState<string[]>([]);

  const lastSubmitted = requests.find((r) => r.id === lastSubmittedId) ?? null;
  const selected = requests.find((r) => r.id === selectedId) ?? null;

  const refresh = useCallback(
    async (zone = tz) => {
      try {
        const data = await fetchTimeOff(zone);
        setRequests(data.requests);
        setBalances(data.balances);
        setRules(data.rules);
        setYear(data.year);
      } catch (error) {
        showError('Could not load your time off.', error);
      }
    },
    [showError, tz],
  );

  // Check the form against the rules a moment after the type or dates change.
  const { type, startDate, endDate } = form;
  useEffect(() => {
    if (!startDate || !endDate || endDate < startDate) {
      setFormWarnings([]);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      checkTimeOff(type, startDate, endDate)
        .then((w) => live && setFormWarnings(w))
        // A failed check isn't worth an error: the server checks again when it's sent.
        .catch(() => live && setFormWarnings([]));
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [type, startDate, endDate]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = validateTimeOffForm(form);
    if (problem) {
      setFormError(problem);
      return;
    }

    setFormError('');
    clearError();
    setIsSubmitting(true);
    try {
      const created = await requestTimeOff(form.type, form.startDate, form.endDate, form.notes.trim());
      setRequests((prev) => [created, ...prev.filter((r) => r.id !== created.id)]);
      setLastSubmittedId(created.id);
      setForm(DEFAULT_TIME_OFF_FORM);
      onSubmitted?.(created);
      // Reload so the new request lists any of my shifts during it.
      void refresh();
    } catch (error) {
      // Stay on the form so nothing typed is lost (e.g. overlapping days).
      setFormError(error instanceof Error ? error.message : 'Could not submit the request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const cancel = async (request: TimeOffRequest) => {
    clearError();
    try {
      const updated = await cancelTimeOff(request.id);
      // Cancelled time off no longer lists the shifts during it.
      setRequests((prev) => prev.map((r) => (r.id === updated.id ? { ...updated, scheduledShifts: [] } : r)));
      showNotice(`Your ${request.type.toLowerCase()} request (${request.dates}) was cancelled.`);
    } catch (error) {
      showError('Could not cancel the request.', error);
      await refresh();
    }
  };

  const reset = () => {
    setRequests([]);
    setLastSubmittedId(null);
    setSelectedId(null);
    setFilter('All');
    setForm(DEFAULT_TIME_OFF_FORM);
    setFormError('');
    setFormWarnings([]);
    setBalances([]);
    setRules(NO_TIME_OFF_RULES);
  };

  return {
    requests,
    balances,
    rules,
    year,
    form,
    formWarnings,
    setForm,
    formError,
    isSubmitting,
    lastSubmitted,
    selected,
    select: setSelectedId,
    filter,
    setFilter,
    refresh,
    submit,
    cancel,
    reset,
  };
}

export type TimeOffController = ReturnType<typeof useTimeOff>;
