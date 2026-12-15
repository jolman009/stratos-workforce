import { ReactNode } from 'react';
import { DateTime } from 'luxon';
import { ArrowLeft, CalendarClock, Coffee, LogIn, LogOut, Timer } from 'lucide-react';
import Layout from '../../components/Layout';
import { Screen, User } from '../../types';
import { arrivalLabel, ClockHistoryController, departureLabel, formatDuration, formatHours, formatTime, sessionTimeline, TimelineStep } from './useClockHistory';

interface ClockSessionScreenProps {
  banner?: ReactNode;
  onNavigate: (screen: Screen) => void;
  history: Pick<ClockHistoryController, 'selected'>;
  tz: string;
  user: User;
}

const icons: Record<TimelineStep['kind'], ReactNode> = {
  in: <LogIn size={16} />,
  break: <Coffee size={16} />,
  out: <LogOut size={16} />,
  open: <Timer size={16} />,
};

const toneText = { ok: 'text-secondary', late: 'text-error', early: 'text-primary' };

/** One clock-in in full: worked and break time, the scheduled shift next to the real times, and every tap. */
export function ClockSessionScreen({ banner, onNavigate, history, tz, user }: ClockSessionScreenProps) {
  const s = history.selected;
  const back = (
    <button type="button" onClick={() => onNavigate('history')} className="mt-4 mb-6 flex items-center gap-2 text-sm font-bold text-primary hover:underline">
      <ArrowLeft size={16} /> Clock history
    </button>
  );

  if (!s) {
    return (
      <Layout currentScreen="history" onNavigate={onNavigate} user={user} title="Clock-in" banner={banner}>
        {back}
        <p className="text-on-surface-variant">That clock-in isn’t loaded. Open it again from your clock history.</p>
      </Layout>
    );
  }

  const day = DateTime.fromISO(s.clockInAt).setZone(tz);
  const arrival = arrivalLabel(s);
  const departure = departureLabel(s);

  return (
    <Layout currentScreen="history" onNavigate={onNavigate} user={user} title="Clock-in" banner={banner}>
      {back}

      <section className="rounded-xl p-6 mb-6 bg-surface-container-lowest border border-outline-variant/10">
        <p className="text-sm font-semibold text-on-surface-variant">{day.toFormat('cccc, LLL d, yyyy')}</p>
        <h2 className="font-headline text-2xl font-extrabold text-primary mt-1">{s.shift?.name ?? 'Unscheduled clock-in'}</h2>
        {s.open && <p className="mt-2 inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-secondary text-white">{s.onBreak ? 'On a break now' : 'In progress'}</p>}
        <dl className="grid grid-cols-2 gap-4 mt-5">
          <div>
            <dt className="text-[10px] uppercase tracking-widest text-outline font-semibold">Worked</dt>
            <dd className="font-headline text-xl font-bold text-on-surface">{formatHours(s.workedMinutes)}</dd>
            <dd className="text-xs text-on-surface-variant">{formatDuration(s.workedMinutes)}</dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-widest text-outline font-semibold">Breaks</dt>
            <dd className="font-headline text-xl font-bold text-on-surface">{formatDuration(s.breakMinutes)}</dd>
            <dd className="text-xs text-on-surface-variant">
              {s.breaks.length} break{s.breaks.length === 1 ? '' : 's'}
            </dd>
          </div>
        </dl>
        {s.open && <p className="text-xs text-on-surface-variant mt-3">Totals are as of when this screen was loaded.</p>}
        {s.edit && (
          <p role="note" className="mt-4 rounded-lg bg-primary/5 border border-primary/15 px-3 py-2 text-sm text-on-surface">
            <span className="font-semibold">Fixed by {s.edit.by}</span> on {DateTime.fromISO(s.edit.at).setZone(tz).toFormat('LLL d')}
            {s.edit.reason ? <>: “{s.edit.reason}”</> : '.'}
          </p>
        )}
      </section>

      <section className="rounded-xl p-5 mb-6 bg-surface-container-low">
        <h3 className="font-bold text-on-surface flex items-center gap-2 mb-3">
          <CalendarClock size={18} className="text-primary" /> Scheduled vs. actual
        </h3>
        {s.shift ? (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-widest text-outline">
                <th className="text-left font-semibold pb-2"></th>
                <th className="text-left font-semibold pb-2">Scheduled</th>
                <th className="text-left font-semibold pb-2">Actual</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className="text-left font-semibold text-on-surface-variant py-1">Start</th>
                <td className="py-1">{formatTime(s.shift.startUtc, tz)}</td>
                <td className="py-1">
                  {formatTime(s.clockInAt, tz)}
                  {arrival && <span className={`block text-xs font-semibold ${toneText[arrival.tone]}`}>{arrival.text}</span>}
                </td>
              </tr>
              <tr>
                <th scope="row" className="text-left font-semibold text-on-surface-variant py-1">End</th>
                <td className="py-1">{formatTime(s.shift.endUtc, tz)}</td>
                <td className="py-1">
                  {s.clockOutAt ? formatTime(s.clockOutAt, tz) : 'Still clocked in'}
                  {departure && <span className={`block text-xs font-semibold ${toneText[departure.tone]}`}>{departure.text}</span>}
                </td>
              </tr>
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-on-surface-variant">This clock-in didn’t match one of your scheduled shifts, so there’s nothing to compare it with.</p>
        )}
      </section>

      <section className="mb-8">
        <h3 className="font-headline text-lg font-bold text-on-surface mb-4">Timeline</h3>
        <ol className="relative border-l-2 border-outline-variant/30 ml-3 space-y-6">
          {sessionTimeline(s, tz).map((step, i) => (
            <li key={i} className="pl-6 relative">
              <span className={`absolute -left-[13px] top-0 w-6 h-6 rounded-full flex items-center justify-center bg-surface ${step.kind === 'open' ? 'text-secondary' : 'text-primary'}`}>
                {icons[step.kind]}
              </span>
              <p className="font-bold text-on-surface">{step.title}</p>
              <p className="text-xs text-on-surface-variant">
                {step.time}
                {step.detail ? ` · ${step.detail}` : ''}
              </p>
            </li>
          ))}
        </ol>
        <p className="text-xs text-on-surface-variant mt-6">Times come from the scheduling server, not your phone. If something looks wrong, tell your manager.</p>
      </section>
    </Layout>
  );
}
