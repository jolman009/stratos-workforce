import { useCallback, useState } from 'react';
import { fetchUpcomingShifts } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { Shift } from '../../types';

/** Upcoming shifts for the Schedule. (Past clock-ins live in features/clock-history.) */
export function useShifts({ feedback }: { feedback: Pick<Feedback, 'showError'> }) {
  const { showError } = feedback;
  const [upcomingShifts, setUpcomingShifts] = useState<Shift[]>([]);

  /** `tz` is the business's time zone, so shift times match what the admin sees. */
  const refresh = useCallback(
    async (tz: string) => {
      try {
        setUpcomingShifts(await fetchUpcomingShifts(tz));
      } catch (error) {
        showError('Could not load your shifts.', error);
      }
    },
    [showError],
  );

  const reset = () => {
    setUpcomingShifts([]);
  };

  return { upcomingShifts, nextShift: upcomingShifts[0] as Shift | undefined, refresh, reset };
}
