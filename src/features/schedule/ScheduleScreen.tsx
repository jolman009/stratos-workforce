import { ReactNode, useState } from 'react';
import { ArrowLeftRight, ChevronRight, Search, Settings, Timer, Users } from 'lucide-react';
import Layout from '../../components/Layout';
import { useScrollToFocus } from '../../lib/useScrollToFocus';
import { FilterChips } from '../../components/FilterChips';
import { SearchSortBar } from '../../components/SearchSortBar';
import { applyShiftView, DEFAULT_SHIFT_VIEW, isShiftViewChanged, SHIFT_SORT_OPTIONS, SHIFT_WHEN_OPTIONS, shiftPlaces, type ShiftView } from './scheduleFilters';
import { ShiftCard } from '../../components/ShiftCard';
import { Screen, Shift, User } from '../../types';
import type { ClockController } from '../clock/useClock';
import { ShiftActionSheet } from '../shift-changes/ShiftActionSheet';
import type { ShiftChangesController } from '../shift-changes/useShiftChanges';

interface ScheduleScreenProps {
  banner?: ReactNode;
  /** Set when an alert opened this screen: the shift (shift id) to point out. */
  focusShiftId?: string | null;
  clock: Pick<ClockController, 'clockState' | 'clockIn' | 'startBreak' | 'stopBreak'>;
  nextShift?: Shift;
  onNavigate: (screen: Screen) => void;
  /** Swaps, call-outs and open shifts. */
  shiftChanges: Pick<ShiftChangesController, 'busyId' | 'loadSwapOptions' | 'askSwap' | 'callOut' | 'needsAnswer' | 'openShifts'>;
  upcomingShifts: Shift[];
  /** The business's time zone, for "Today" and for searching by day. */
  tz: string;
  /** Search, chips and sort for the shift list. */
  view: ShiftView;
  onViewChange: (view: ShiftView) => void;
  user: User;
}

/**
 * Weekly Schedule: the next shift with a clock button, then every upcoming shift. Tapping a
 * shift opens its actions (swap, call out); the Shift Changes card leads to open shifts and requests.
 */
export function ScheduleScreen({ banner, focusShiftId, clock, nextShift, onNavigate, shiftChanges, upcomingShifts, tz, view, onViewChange, user }: ScheduleScreenProps) {
  const { clockState, clockIn, startBreak, stopBreak } = clock;
  const [selected, setSelected] = useState<Shift | null>(null);
  const { needsAnswer, openShifts } = shiftChanges;
  const listed = applyShiftView(upcomingShifts, view, tz);
  const places = shiftPlaces(upcomingShifts);
  const narrowed = isShiftViewChanged(view);
  const update = (change: Partial<ShiftView>) => onViewChange({ ...view, ...change });
  // An alert pointing at a shift should find it even if a filter would hide it.
  const shown = focusShiftId && !listed.some((s) => s.shiftId === focusShiftId) ? upcomingShifts : listed;
  const focused = focusShiftId ? upcomingShifts.find((s) => s.shiftId === focusShiftId) : undefined;
  useScrollToFocus(focused?.id);
  const changesHint =
    needsAnswer > 0
      ? `${needsAnswer} swap request${needsAnswer === 1 ? '' : 's'} waiting for your answer`
      : openShifts.length > 0
        ? `${openShifts.length} open shift${openShifts.length === 1 ? '' : 's'} you could pick up`
        : 'Pick up open shifts and see your swap requests';

  return (
    <Layout currentScreen="schedule" onNavigate={onNavigate} user={user} title="Weekly Schedule" banner={banner}>
      <section className="mt-4 mb-8 overflow-x-auto no-scrollbar">
        <div className="flex gap-2 pb-2">
          {upcomingShifts.map((shift, index) => {
            const date = shift.date.split(' ')[1] ?? shift.date;
            const isActive = index === 0;
            return (
              <div key={shift.id} className={`flex-shrink-0 w-16 h-20 rounded-xl flex flex-col items-center justify-center transition-all ${isActive ? 'bg-primary-container text-on-primary shadow-lg' : 'bg-surface-container-low text-on-surface opacity-80 scale-95'}`}>
                <span className={`text-xs font-label ${isActive ? 'text-on-primary-container' : 'text-on-surface-variant'}`}>{shift.day}</span>
                <span className="text-xl font-headline font-extrabold">{date}</span>
                {isActive && <div className="w-1.5 h-1.5 rounded-full bg-secondary-container mt-1"></div>}
              </div>
            );
          })}
        </div>
      </section>
      {focusShiftId && !focused && (
        <p role="status" className="mb-6 rounded-xl bg-surface-container-high px-4 py-3 text-sm text-on-surface-variant">
          That shift isn’t on your upcoming schedule anymore. It may have ended, been moved to someone else, or been removed.
        </p>
      )}
      <section className="space-y-6">
        <div className="group relative bg-surface-container-lowest rounded-xl p-6 shadow-[0px_20px_40px_rgba(7,30,39,0.06)] overflow-hidden border border-outline-variant/10">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary-container/5 rounded-full -mr-12 -mt-12"></div>
          <div className="flex justify-between items-start mb-6">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <div className="w-2 h-2 rounded-full bg-secondary"></div>
                <span className="text-xs font-semibold tracking-wider text-secondary uppercase">{clockState.isClockedIn ? 'Current Shift' : 'Next Shift'}</span>
              </div>
              <h2 className="text-2xl font-headline font-extrabold text-primary">{nextShift ? `${nextShift.startTime} - ${nextShift.endTime}` : 'No shift scheduled'}</h2>
            </div>
            <button type="button" onClick={() => onNavigate('profile')} className="text-outline hover:text-primary transition-colors">
              <Settings size={20} />
            </button>
          </div>
          {nextShift && (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-primary">
                  <Search size={20} />
                </div>
                <div>
                  <p className="text-xs text-on-surface-variant font-medium">Location</p>
                  <p className="text-sm font-semibold text-on-surface">{nextShift.location}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-primary">
                  <Users size={20} />
                </div>
                <div>
                  <p className="text-xs text-on-surface-variant font-medium">Team Leader</p>
                  <p className="text-sm font-semibold text-on-surface">{nextShift.teamLeader ?? 'Operations Lead'}</p>
                </div>
              </div>
            </div>
          )}
          <div className="mt-8">
            <button type="button" onClick={clockState.isBreakActive ? stopBreak : clockState.isClockedIn ? startBreak : clockIn} className="w-full py-4 bg-secondary text-on-secondary rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform">
              <Timer size={20} />
              {clockState.isBreakActive ? 'Stop Break' : clockState.isClockedIn ? 'Start Break' : 'Clock In For Shift'}
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('shift-changes')}
          className="w-full rounded-xl p-5 flex items-center justify-between bg-primary/5 border border-primary/15 text-left hover:bg-primary/10 transition-colors"
        >
          <span className="flex items-center gap-3">
            <ArrowLeftRight className="text-primary" size={22} />
            <span>
              <span className="block font-bold text-on-surface">Shift Changes</span>
              <span className={`block text-xs ${needsAnswer > 0 ? 'text-error font-semibold' : 'text-on-surface-variant'}`}>{changesHint}</span>
            </span>
          </span>
          <ChevronRight className="text-outline" size={20} />
        </button>
        <div className="space-y-4">
          {upcomingShifts.length > 0 && (
            <div className="space-y-3">
              <SearchSortBar
                query={view.query}
                onQueryChange={(query) => update({ query })}
                placeholder="Day, date or shift"
                searchLabel="Search your shifts"
                sort={view.sort}
                sortOptions={SHIFT_SORT_OPTIONS}
                onSortChange={(sort) => update({ sort })}
              />
              <FilterChips label="When" options={SHIFT_WHEN_OPTIONS} value={view.when} onChange={(when) => update({ when })} />
              {places.length > 1 && (
                <FilterChips
                  label="Shift"
                  options={[{ id: '', label: 'Every shift' }, ...places.map((p) => ({ id: p, label: p }))]}
                  value={view.place ?? ''}
                  onChange={(place) => update({ place: place || null })}
                />
              )}
              <p className="text-xs text-on-surface-variant" aria-live="polite">
                {narrowed ? `Showing ${listed.length} of ${upcomingShifts.length} shifts.` : ''}
                {shown.length > 0 ? `${narrowed ? ' ' : ''}Tap a shift to swap it or call out.` : ''}
              </p>
            </div>
          )}
          {shown.map((shift) => (
            <ShiftCard key={shift.id} shift={shift} variant="schedule" onSelect={setSelected} highlight={shift.id === focused?.id} />
          ))}
          {upcomingShifts.length > 0 && shown.length === 0 && (
            <div className="rounded-xl bg-surface-container-low p-6 text-center">
              <p className="font-bold text-on-surface">No shifts match</p>
              <p className="mt-1 text-sm text-on-surface-variant">Try another search, or clear it to see all your shifts.</p>
              <button type="button" onClick={() => onViewChange(DEFAULT_SHIFT_VIEW)} className="mt-3 text-sm font-bold text-primary hover:underline">
                Clear search and filters
              </button>
            </div>
          )}
        </div>
      </section>
      {selected && <ShiftActionSheet shift={selected} shiftChanges={shiftChanges} onClose={() => setSelected(null)} />}
    </Layout>
  );
}
