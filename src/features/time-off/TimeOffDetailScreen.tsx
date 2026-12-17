import { ReactNode, useState } from 'react';
import { DateTime } from 'luxon';
import { Activity, AlertTriangle, ArrowLeft, CalendarDays, CheckCircle2, Clock, Send, XCircle } from 'lucide-react';
import Layout from '../../components/Layout';
import { StatusPill } from '../../components/TimeOff';
import { Screen, TimeOffRequest, User } from '../../types';
import { countLeaveDays, type LeaveBalance, type TimeOffRules } from '../../api/admin';
import { balanceFor, leftText, type TimeOffController } from './useTimeOff';

interface TimeOffDetailScreenProps {
  banner?: ReactNode;
  onNavigate: (screen: Screen) => void;
  /** The business's time zone, so times match what the manager sees. */
  tz: string;
  timeOff: Pick<TimeOffController, 'selected' | 'balances' | 'rules' | 'cancel'>;
  user: User;
}

/** "Dec 12, 2026 at 5:00 PM" in the business's time zone. */
export function formatWhen(iso: string, tz: string) {
  const d = DateTime.fromISO(iso).setZone(tz);
  return (d.isValid ? d : DateTime.fromISO(iso)).toFormat("LLL d, yyyy 'at' h:mm a");
}

interface Step {
  icon: ReactNode;
  title: string;
  when?: string;
  note?: string;
  muted?: boolean;
}

/** What happened to a request so far, oldest first: asked, then decided, cancelled, or still waiting. */
export function requestHistory(r: TimeOffRequest, tz: string): Step[] {
  const when = (iso?: string) => (iso ? formatWhen(iso, tz) : undefined);
  const steps: Step[] = [
    r.source === 'manager'
      ? { icon: <CalendarDays size={18} />, title: 'Added by your manager', when: when(r.submittedAt), note: r.notes }
      : { icon: <Send size={18} />, title: 'You asked for it', when: when(r.submittedAt), note: r.notes },
  ];
  if (r.status === 'Approved' && r.source !== 'manager') {
    steps.push({ icon: <CheckCircle2 size={18} />, title: `Approved${r.approver ? ` by ${r.approver}` : ''}`, when: when(r.decidedAt), note: r.decisionNote });
  }
  if (r.status === 'Rejected') {
    steps.push({ icon: <XCircle size={18} />, title: `Denied${r.approver ? ` by ${r.approver}` : ''}`, when: when(r.decidedAt), note: r.decisionNote });
  }
  if (r.status === 'Cancelled') {
    // A request that was approved first keeps that step, so the whole story shows.
    if (r.decidedAt) steps.push({ icon: <CheckCircle2 size={18} />, title: `Approved${r.approver ? ` by ${r.approver}` : ''}`, when: when(r.decidedAt), note: r.decisionNote });
    steps.push({ icon: <XCircle size={18} />, title: 'You cancelled it', when: when(r.cancelledAt) });
  }
  if (r.status === 'Pending') steps.push({ icon: <Clock size={18} />, title: 'Waiting for your manager', note: 'You’ll get an alert when it’s decided.', muted: true });
  return steps;
}

/**
 * What the request does to the worker's balance, in one sentence. Days are counted the
 * business's way (every day, or weekdays only). Types without a yearly limit don't use one.
 */
export function balanceEffect(r: TimeOffRequest, balances: LeaveBalance[], countDays: TimeOffRules['countDays'] = 'all') {
  const n = r.startDate && r.endDate ? countLeaveDays(r.startDate, r.endDate, countDays) : r.businessDays;
  const unit = countDays === 'weekdays' ? 'weekday' : 'day';
  const days = `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (r.status === 'Rejected' || r.status === 'Cancelled') return 'This doesn’t count against your balance.';
  const b = balanceFor(balances, r.type);
  if (!b) return `${days}. ${r.type} leave has no yearly limit.`;
  return `${r.status === 'Pending' ? 'Holds' : 'Uses'} ${days} of your ${r.type.toLowerCase()} balance. ${leftText(b)} this year.`;
}

/** One time-off request in full: dates, status, its history, the balance it uses and my shifts during it. */
export function TimeOffDetailScreen({ banner, onNavigate, tz, timeOff, user }: TimeOffDetailScreenProps) {
  const { selected: r, balances, rules, cancel } = timeOff;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const back = (
    <button type="button" onClick={() => onNavigate('time-off')} className="mt-4 mb-6 flex items-center gap-2 text-sm font-bold text-primary hover:underline">
      <ArrowLeft size={16} /> All requests
    </button>
  );

  if (!r) {
    return (
      <Layout currentScreen="time-off" onNavigate={onNavigate} user={user} title="Time Off Request" banner={banner}>
        {back}
        <p className="text-sm text-on-surface-variant">This request isn’t in your list any more. Go back to see all your time off.</p>
      </Layout>
    );
  }

  const shifts = r.scheduledShifts ?? [];
  const doCancel = async () => {
    setBusy(true);
    await cancel(r);
    setBusy(false);
    setConfirming(false);
  };

  return (
    <Layout currentScreen="time-off" onNavigate={onNavigate} user={user} title="Time Off Request" banner={banner}>
      {back}
      <section className="bg-surface-container-lowest rounded-xl p-6 shadow-[0px_20px_40px_rgba(7,30,39,0.06)] border border-outline-variant/10 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg flex items-center justify-center text-primary bg-surface-container-highest">
              {r.type === 'Sick' ? <Activity size={24} /> : <CalendarDays size={24} />}
            </div>
            <div>
              <h2 className="font-headline text-xl font-extrabold text-primary">{r.title}</h2>
              <p className="text-sm font-medium text-on-surface-variant">{r.dates}</p>
            </div>
          </div>
          <StatusPill status={r.status} />
        </div>
        <dl className="grid grid-cols-2 gap-4 mt-6">
          <div>
            <dt className="text-[10px] uppercase tracking-widest text-outline font-semibold">Length</dt>
            <dd className="font-headline font-bold text-on-surface">{r.duration}</dd>
          </div>
          <div>
            <dt className="text-[10px] uppercase tracking-widest text-outline font-semibold">{rules.countDays === 'weekdays' ? 'Weekdays' : 'Counts as'}</dt>
            <dd className="font-headline font-bold text-on-surface">
              {r.startDate && r.endDate ? countLeaveDays(r.startDate, r.endDate, rules.countDays) : r.businessDays} {rules.countDays === 'weekdays' ? '' : 'days'}
            </dd>
          </div>
        </dl>
        <p className="text-sm text-on-surface-variant mt-4">{balanceEffect(r, balances, rules.countDays)}</p>
      </section>

      {r.status === 'Pending' && (r.warnings?.length ?? 0) > 0 && <RuleWarnings warnings={r.warnings!} note="Your manager sees these too and can still approve it." />}

      {shifts.length > 0 && (
        <section className="rounded-xl p-5 mb-6 bg-error/5 border border-error/20">
          <h3 className="font-bold text-on-surface flex items-center gap-2">
            <AlertTriangle size={18} className="text-error" /> You’re still on {shifts.length === 1 ? 'a shift' : `${shifts.length} shifts`} during this time
          </h3>
          <p className="text-sm text-on-surface-variant mt-1 mb-3">
            {r.status === 'Pending' ? 'Approving the request won’t take you off' : 'Your time off doesn’t take you off'} {shifts.length === 1 ? 'it' : 'them'}. Ask your manager to
            reassign {shifts.length === 1 ? 'it' : 'them'}, or swap from the Schedule.
          </p>
          <ul className="space-y-2">
            {shifts.map((s) => (
              <li key={s.assignmentId} className="text-sm">
                <span className="font-semibold text-on-surface">
                  {s.day} {s.date}
                </span>{' '}
                <span className="text-on-surface-variant">
                  {s.time} · {s.name}
                </span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => onNavigate('schedule')} className="mt-3 text-sm font-bold text-primary hover:underline">
            Open Schedule
          </button>
        </section>
      )}

      <section className="mb-8">
        <h3 className="font-headline text-lg font-bold text-on-surface mb-4">History</h3>
        <ol className="relative border-l-2 border-outline-variant/30 ml-3 space-y-6">
          {requestHistory(r, tz).map((step, i) => (
            <li key={i} className="pl-6 relative">
              <span className={`absolute -left-[13px] top-0 w-6 h-6 rounded-full flex items-center justify-center bg-surface ${step.muted ? 'text-outline' : 'text-primary'}`}>{step.icon}</span>
              <p className={`font-bold ${step.muted ? 'text-on-surface-variant' : 'text-on-surface'}`}>{step.title}</p>
              {step.when && <p className="text-xs text-on-surface-variant">{step.when}</p>}
              {step.note && <p className="text-sm text-on-surface-variant italic mt-1">“{step.note}”</p>}
            </li>
          ))}
        </ol>
      </section>

      {r.canCancel && (
        <section className="mb-8">
          {confirming ? (
            <div className="rounded-xl p-5 bg-surface-container-low space-y-3">
              <p className="text-sm text-on-surface">
                Cancel this request? {r.status === 'Approved' ? 'Your manager will be told, and you’d need to ask again.' : 'You can ask again later.'}
              </p>
              <div className="flex gap-3">
                <button type="button" onClick={() => setConfirming(false)} className="flex-1 py-3 bg-surface-container-high rounded-xl font-bold">
                  Keep it
                </button>
                <button type="button" disabled={busy} onClick={() => void doCancel()} className="flex-1 py-3 bg-error text-white rounded-xl font-bold disabled:opacity-50">
                  {busy ? 'Cancelling…' : 'Cancel request'}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirming(true)} className="w-full py-3 rounded-xl font-bold text-error border border-error/30 hover:bg-error/5">
              Cancel request
            </button>
          )}
        </section>
      )}
    </Layout>
  );
}

/** Notes about the business's time-off rules. They never stop a request. */
export function RuleWarnings({ warnings, note }: { warnings: string[]; note: string }) {
  return (
    <section role="status" className="rounded-xl p-5 mb-6 bg-tertiary/5 border border-tertiary/20">
      <h3 className="font-bold text-on-surface flex items-center gap-2">
        <AlertTriangle size={18} className="text-tertiary" /> {warnings.length === 1 ? 'Something to know' : 'Some things to know'}
      </h3>
      <ul className="mt-2 space-y-1 list-disc pl-5">
        {warnings.map((w) => (
          <li key={w} className="text-sm text-on-surface">
            {w}
          </li>
        ))}
      </ul>
      <p className="text-xs text-on-surface-variant mt-2">{note}</p>
    </section>
  );
}
