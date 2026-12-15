import { ReactNode } from 'react';
import { LogOut, Timer } from 'lucide-react';
import Layout from '../../components/Layout';
import { ClockCard, ProgressCard, TimesheetCard } from '../../components/Dashboard';
import { greetingFor, nextShiftMessage } from '../../api/admin';
import { formatBreakDuration, formatClockTime, formatHoursAndMinutes } from '../../lib/format';
import { Screen, Shift, User } from '../../types';
import type { ClockController } from './useClock';

interface DashboardScreenProps {
  banner?: ReactNode;
  clock: ClockController;
  nextShift?: Shift;
  onNavigate: (screen: Screen) => void;
  /** The business's time zone, so times match the admin dashboard. */
  tz?: string;
  user: User;
}

/** Home: greeting, the clock in/out card, today's progress and breaks. */
export function DashboardScreen({ banner, clock, nextShift, onNavigate, tz, user }: DashboardScreenProps) {
  const { clockState, clockIn, clockOut, startBreak, stopBreak, breakTimeRemaining, totalWorkedSeconds, totalBreakSeconds } = clock;

  return (
    <Layout currentScreen="dashboard" onNavigate={onNavigate} user={user} banner={banner}>
      <section className="mb-10 pt-4">
        <h2 className="font-headline font-extrabold text-[3.5rem] leading-[1.1] text-primary tracking-tight mb-2">
          {greetingFor(Date.now(), tz)},
          <br />
          {user.name.split(' ')[0]}.
        </h2>
        <p className="text-on-surface-variant font-medium text-lg">
          {clockState.isClockedIn ? 'You are on the clock.' : nextShift ? 'Ready to begin your scheduled shift?' : 'No shift coming up right now.'}
        </p>
      </section>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="md:col-span-2">
          <ClockCard
            isClockedIn={clockState.isClockedIn}
            onClockIn={clockIn}
            onClockOut={clockOut}
            onStartBreak={startBreak}
            onStopBreak={stopBreak}
            isBreakActive={clockState.isBreakActive}
            breakTimeRemaining={breakTimeRemaining}
            elapsedTime={formatHoursAndMinutes(totalWorkedSeconds)}
            startTime={clockState.lastClockInAt ? formatClockTime(new Date(clockState.lastClockInAt), tz) : undefined}
            shiftMessage={nextShiftMessage(nextShift, Date.now(), tz)}
          />
        </div>
        <ProgressCard progress={Math.floor(totalWorkedSeconds / 60)} />
        <div className="bg-surface-container-highest rounded-xl p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-widest text-on-surface-variant mb-2">15-Minute Breaks</h4>
              <p className="text-sm text-on-surface-variant">Break usage today: {formatBreakDuration(totalBreakSeconds)}</p>
            </div>
            <button type="button" onClick={() => onNavigate('history')} className="text-sm font-bold text-primary hover:underline">
              View History
            </button>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between p-3 bg-surface-container-lowest/50 rounded-lg">
              <span className="text-sm font-semibold text-on-surface-variant">Morning Break</span>
              <span className={`text-[10px] font-bold ${clockState.isBreakActive ? 'text-secondary' : 'text-slate-400'}`}>
                {clockState.isBreakActive ? 'IN PROGRESS' : clockState.isClockedIn ? 'AVAILABLE' : 'LOCKED'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 mt-4">
              <button
                onClick={startBreak}
                className={`flex items-center justify-center gap-2 py-3 rounded-lg font-bold text-sm transition-all ${clockState.isClockedIn && !clockState.isBreakActive ? 'bg-primary text-white hover:opacity-90' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
                disabled={!clockState.isClockedIn || clockState.isBreakActive}
              >
                <Timer size={18} />
                Start Break
              </button>
              <button
                onClick={stopBreak}
                className={`flex items-center justify-center gap-2 py-3 rounded-lg font-bold text-sm transition-all ${clockState.isBreakActive ? 'bg-tertiary text-white hover:opacity-90' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
                disabled={!clockState.isBreakActive}
              >
                <LogOut size={18} />
                Stop Break
              </button>
            </div>
            {!clockState.isClockedIn && <p className="text-[11px] text-center text-on-surface-variant/60 italic pt-2">Clock in required to access breaks.</p>}
          </div>
        </div>
        <div className="md:col-span-2">
          <TimesheetCard onViewHistory={() => onNavigate('history')} />
        </div>
      </div>
    </Layout>
  );
}
