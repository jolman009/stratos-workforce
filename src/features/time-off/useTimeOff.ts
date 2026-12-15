import { FormEvent, useCallback, useState } from 'react';
import { BALANCE_LIMITS, DEFAULT_TIME_OFF_FORM } from '../../appState';
import { cancelTimeOff, countBusinessDays, fetchTimeOff, requestTimeOff } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { LeaveType, TimeOffFormState, TimeOffRequest } from '../../types';

export type Balances = Record<'Vacation' | 'Sick' | 'Personal', number>;

/**
 * Days left per leave type. Pending and approved requests count against the balance;
 * denied and cancelled ones don't. (The limits are still fixed in this app: the admin
 * dashboard doesn't have allowances yet.)
 */
export function computeBalances(requests: TimeOffRequest[]): Balances {
  const used: Record<LeaveType, number> = { Vacation: 0, Sick: 0, Personal: 0, Bereavement: 0, Other: 0 };
  for (const request of requests) {
    if (request.status === 'Pending' || request.status === 'Approved') used[request.type] += request.businessDays;
  }
  return {
    Vacation: Math.max(BALANCE_LIMITS.Vacation - used.Vacation, 0),
    Sick: Math.max(BALANCE_LIMITS.Sick - used.Sick, 0),
    Personal: Math.max(BALANCE_LIMITS.Personal - used.Personal, 0),
  };
}

/** Checks the form before it's sent. Returns a message for the worker, or null if it's fine. */
export function validateTimeOffForm(form: TimeOffFormState, balances: Balances): string | null {
  if (!form.startDate || !form.endDate) return 'Choose a start date and end date before submitting.';
  if (form.endDate < form.startDate) return 'The end date needs to be on or after the start date.';
  const businessDays = countBusinessDays(form.startDate, form.endDate);
  if (businessDays === 0 && form.type !== 'Sick') return 'Choose at least one weekday for this request.';
  if (form.type in balances) {
    const available = balances[form.type as keyof Balances];
    if (businessDays > available) return `You only have ${available} ${form.type.toLowerCase()} day(s) available.`;
  }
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

  const balances = computeBalances(requests);
  const lastSubmitted = requests.find((r) => r.id === lastSubmittedId) ?? null;
  const selected = requests.find((r) => r.id === selectedId) ?? null;

  const refresh = useCallback(
    async (zone = tz) => {
      try {
        setRequests(await fetchTimeOff(zone));
      } catch (error) {
        showError('Could not load your time off.', error);
      }
    },
    [showError, tz],
  );

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = validateTimeOffForm(form, balances);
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
  };

  return {
    requests,
    balances,
    form,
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
