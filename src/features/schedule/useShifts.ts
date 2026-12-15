import { useCallback, useState } from 'react';
import { fetchUpcomingShifts } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { Shift } from '../../types';
import { DEFAULT_SHIFT_VIEW, type ShiftView } from './scheduleFilters';

/** Upcoming shifts for the Schedule. (Past clock-ins live in features/clock-history.) */
export function useShifts({ feedback }: { feedback: Pick<Feedback, 'showError'> }) {
  const { showError } = feedback;
  const [upcomingShifts, setUpcomingShifts] = useState<Shift[]>([]);
  // The search, chips and sort on the Schedule; kept here so they survive leaving the screen.
  const [view, setView] = useState<ShiftView>(DEFAULT_SHIFT_VIEW);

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
    setView(DEFAULT_SHIFT_VIEW);
  };

  return { upcomingShifts, nextShift: upcomingShifts[0] as Shift | undefined, view, setView, refresh, reset };
}
