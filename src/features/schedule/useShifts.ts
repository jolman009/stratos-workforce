import { useCallback, useState } from 'react';
import { fetchPunchHistory, fetchUpcomingShifts } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { Shift } from '../../types';

/** Upcoming shifts (Schedule) and finished ones built from clock punches (Recent Shifts). */
export function useShifts({ feedback }: { feedback: Pick<Feedback, 'showError'> }) {
  const { showError } = feedback;
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [upcomingShifts, setUpcomingShifts] = useState<Shift[]>([]);

  /** `tz` is the business's time zone, so shift times match what the admin sees. */
  const refresh = useCallback(
    async (tz: string) => {
      try {
        const [upcoming, history] = await Promise.all([fetchUpcomingShifts(tz), fetchPunchHistory(tz)]);
        setUpcomingShifts(upcoming);
        setShifts(history);
      } catch (error) {
        showError('Could not load your shifts.', error);
      }
    },
    [showError],
  );

  const reset = () => {
    setShifts([]);
    setUpcomingShifts([]);
  };

  return { shifts, upcomingShifts, nextShift: upcomingShifts[0] as Shift | undefined, refresh, reset };
}
