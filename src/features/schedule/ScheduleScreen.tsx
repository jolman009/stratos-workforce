import { ReactNode } from 'react';
import { Plus, Search, Settings, Timer, Users } from 'lucide-react';
import Layout from '../../components/Layout';
import { ShiftCard } from '../../components/ShiftCard';
import { Screen, Shift, User } from '../../types';
import type { ClockController } from '../clock/useClock';

interface ScheduleScreenProps {
  banner?: ReactNode;
  clock: Pick<ClockController, 'clockState' | 'clockIn' | 'startBreak' | 'stopBreak'>;
  nextShift?: Shift;
  onNavigate: (screen: Screen) => void;
  /** Shift swaps are a Phase 2 workflow; for now this explains that. */
  onShiftSwap: () => void;
  upcomingShifts: Shift[];
  user: User;
}

/** Weekly Schedule: the next shift with a clock button, then every upcoming shift. */
export function ScheduleScreen({ banner, clock, nextShift, onNavigate, onShiftSwap, upcomingShifts, user }: ScheduleScreenProps) {
  const { clockState, clockIn, startBreak, stopBreak } = clock;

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
        <div className="space-y-4">
          {upcomingShifts.map((shift) => (
            <ShiftCard key={shift.id} shift={shift} variant="schedule" />
          ))}
        </div>
      </section>
      <button type="button" onClick={onShiftSwap} className="fixed bottom-24 right-6 w-14 h-14 bg-primary text-on-primary rounded-xl shadow-[0px_20px_40px_rgba(7,30,39,0.2)] flex items-center justify-center active:scale-90 transition-transform" aria-label="Create shift swap request">
        <Plus size={24} />
      </button>
    </Layout>
  );
}
