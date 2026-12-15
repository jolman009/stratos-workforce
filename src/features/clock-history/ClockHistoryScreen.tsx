import { ReactNode } from 'react';
import { DateTime } from 'luxon';
import { ChevronRight, Coffee, History } from 'lucide-react';
import Layout from '../../components/Layout';
import { ClockSession, Screen, User } from '../../types';
import { arrivalLabel, ClockHistoryController, formatDuration, formatHours, formatTime, groupByWeek } from './useClockHistory';

interface ClockHistoryScreenProps {
  banner?: ReactNode;
  onNavigate: (screen: Screen) => void;
  history: Pick<ClockHistoryController, 'sessions' | 'loading' | 'loadingOlder' | 'canLoadOlder' | 'loadOlder' | 'loadedFrom' | 'select'>;
  /** The business's time zone and first day of the week, so times and weekly totals match payroll. */
  tz: string;
  weekStartsOn?: number;
  user: User;
}

const toneClass = { ok: 'bg-secondary-container text-on-secondary-container', late: 'bg-error-container text-error', early: 'bg-surface-container-highest text-primary' };

function SessionRow({ s, tz, onOpen }: { s: ClockSession; tz: string; onOpen: () => void; key?: string }) {
  const d = DateTime.fromISO(s.clockInAt).setZone(tz);
  const arrival = arrivalLabel(s);
  const out = s.clockOutAt ? formatTime(s.clockOutAt, tz) : s.onBreak ? 'On break' : 'Now';
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${d.toFormat('cccc, LLL d')}: ${formatHours(s.workedMinutes)}. Open details`}
        className={`w-full text-left rounded-xl p-4 flex items-center gap-4 transition-colors hover:bg-surface-container-low border ${
          s.open ? 'bg-surface-container-highest border-primary/20' : 'bg-surface-container-lowest border-outline-variant/10'
        }`}
      >
        <div className={`w-12 h-12 shrink-0 rounded-lg flex flex-col items-center justify-center ${s.open ? 'bg-primary text-white' : 'bg-surface-container text-primary'}`}>
          <span className="text-[10px] font-bold uppercase">{d.toFormat('ccc')}</span>
          <span className="text-lg font-extrabold leading-none">{d.toFormat('d')}</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-on-surface truncate">{s.shift?.name ?? 'Unscheduled'}</p>
          <p className="text-sm text-on-surface-variant">
            {formatTime(s.clockInAt, tz)} – {out}
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {s.open && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-secondary text-white">In progress</span>}
            {arrival && arrival.tone !== 'ok' && <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${toneClass[arrival.tone]}`}>{arrival.text}</span>}
            {s.breakMinutes > 0 && (
              <span className="text-xs text-on-surface-variant flex items-center gap-1">
                <Coffee size={12} /> {formatDuration(s.breakMinutes)} break
              </span>
            )}
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="font-headline font-bold text-primary">{formatHours(s.workedMinutes)}</p>
          <ChevronRight size={18} className="ml-auto text-outline" />
        </div>
      </button>
    </li>
  );
}

/** Clock History: every clock-in, grouped by pay week with weekly totals. Tap one for its details. */
export function ClockHistoryScreen({ banner, onNavigate, history, tz, weekStartsOn, user }: ClockHistoryScreenProps) {
  const { sessions, loading, loadingOlder, canLoadOlder, loadOlder, loadedFrom, select } = history;
  const weeks = groupByWeek(sessions, tz, weekStartsOn);
  const since = loadedFrom ? DateTime.fromMillis(loadedFrom).setZone(tz).toFormat('LLL d') : null;

  return (
    <Layout currentScreen="history" onNavigate={onNavigate} user={user} title="Clock History" banner={banner}>
      <div className="flex justify-between items-baseline mb-6">
        <h2 className="font-headline text-2xl font-bold text-primary">Clock History</h2>
        {since && <span className="text-on-surface-variant text-sm font-medium">Since {since}</span>}
      </div>

      {sessions.length === 0 && (
        <div className="rounded-xl p-8 text-center bg-surface-container-low">
          <History size={28} className="mx-auto text-outline mb-3" />
          <p className="font-bold text-on-surface">{loading ? 'Loading your clock-ins…' : 'No clock-ins yet'}</p>
          {!loading && <p className="text-sm text-on-surface-variant mt-1">Each time you clock in and out, it shows up here with your breaks.</p>}
        </div>
      )}

      <div className="space-y-8">
        {weeks.map((w) => (
          <section key={w.key} aria-labelledby={`wk-${w.key}`}>
            <div className="flex justify-between items-baseline mb-3">
              <h3 id={`wk-${w.key}`} className="font-headline text-lg font-bold text-on-surface">
                {w.label}
              </h3>
              <span className="text-sm font-semibold text-on-surface-variant">
                {formatHours(w.workedMinutes)} · {w.sessions.length} clock-in{w.sessions.length === 1 ? '' : 's'}
              </span>
            </div>
            <ul className="space-y-3">
              {w.sessions.map((s) => (
                <SessionRow
                  key={s.id}
                  s={s}
                  tz={tz}
                  onOpen={() => {
                    select(s.id);
                    onNavigate('clock-session');
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {canLoadOlder && (
        <button
          type="button"
          disabled={loadingOlder}
          onClick={() => void loadOlder()}
          className="mt-8 w-full py-4 rounded-xl font-bold bg-surface-container-high text-primary hover:bg-surface-container-highest disabled:opacity-50"
        >
          {loadingOlder ? 'Loading…' : 'Show older clock-ins'}
        </button>
      )}
    </Layout>
  );
}
