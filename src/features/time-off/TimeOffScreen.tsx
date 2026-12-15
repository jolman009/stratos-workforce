import { ReactNode } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import Layout from '../../components/Layout';
import { BalanceCard, RequestItem } from '../../components/TimeOff';
import { BALANCE_LIMITS } from '../../appState';
import { Screen, User } from '../../types';
import { statusLabel } from '../../components/TimeOff';
import { TIME_OFF_FILTERS, filterRequests, type TimeOffController } from './useTimeOff';

interface TimeOffScreenProps {
  banner?: ReactNode;
  onNavigate: (screen: Screen) => void;
  timeOff: Pick<TimeOffController, 'balances' | 'requests' | 'lastSubmitted' | 'cancel' | 'select' | 'filter' | 'setFilter'>;
  user: User;
}

/** Time Off: balances and the worker's requests, filtered by status. Tap a request for its details. */
export function TimeOffScreen({ banner, onNavigate, timeOff, user }: TimeOffScreenProps) {
  const { balances, requests, lastSubmitted, cancel, select, filter, setFilter } = timeOff;
  const { shown, counts } = filterRequests(requests, filter);
  const open = (id: string) => {
    select(id);
    onNavigate('time-off-detail');
  };

  return (
    <Layout currentScreen="time-off" onNavigate={onNavigate} user={user} title="Time Off" banner={banner}>
      <section className="mb-10">
        <p className="font-headline text-on-surface-variant font-medium tracking-wide mb-1">YOUR BALANCES</p>
        <h2 className="font-headline text-primary font-extrabold text-4xl tracking-tighter">Plan your next break.</h2>
      </section>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mb-12">
        <div className="md:col-span-12 lg:col-span-5">
          <BalanceCard type="Vacation" balance={balances.Vacation} maxBalance={BALANCE_LIMITS.Vacation} expiry="Dec 31, 2026" variant="large" />
        </div>
        <div className="md:col-span-6 lg:col-span-3">
          <BalanceCard type="Sick" balance={balances.Sick} maxBalance={BALANCE_LIMITS.Sick} />
        </div>
        <div className="md:col-span-6 lg:col-span-4">
          <BalanceCard type="Personal" balance={balances.Personal} maxBalance={BALANCE_LIMITS.Personal} description="Available for non-medical personal emergencies or appointments." variant="wide" />
        </div>
      </div>
      <section className="mb-12">
        <div className="flex justify-between items-end mb-6">
          <div>
            <h3 className="font-headline text-2xl font-bold text-on-surface tracking-tight">Recent Requests</h3>
            <p className="text-on-surface-variant text-sm font-medium">Tracking your upcoming and past absences</p>
          </div>
          {lastSubmitted && (
            <button type="button" onClick={() => open(lastSubmitted.id)} className="text-primary font-bold text-sm hover:underline transition-all">
              Latest Submission
            </button>
          )}
        </div>
        <div role="group" aria-label="Show requests" className="flex gap-2 overflow-x-auto no-scrollbar pb-2 mb-4">
          {TIME_OFF_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`shrink-0 px-4 py-2 rounded-full text-sm font-bold transition-colors ${filter === f ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'}`}
            >
              {f === 'All' ? 'All' : statusLabel(f)} <span className="opacity-70">{counts[f]}</span>
            </button>
          ))}
        </div>
        <div className="space-y-4">
          {requests.length === 0 && <p className="text-sm text-on-surface-variant">No time off yet. Requests you send appear here with their status.</p>}
          {requests.length > 0 && shown.length === 0 && <p className="text-sm text-on-surface-variant">No {statusLabel(filter as Exclude<typeof filter, 'All'>).toLowerCase()} requests.</p>}
          {shown.map((request) => (
            <RequestItem key={request.id} request={request} onCancel={cancel} onOpen={(r) => open(r.id)} />
          ))}
        </div>
      </section>
      <div className="bg-surface-container-high rounded-2xl p-8 flex flex-col md:flex-row items-center gap-8 border border-white/50">
        <div className="flex-1">
          <h4 className="font-headline text-xl font-bold text-primary mb-2">Need more time?</h4>
          <p className="text-on-surface-variant leading-relaxed">Your manager reviews each request in the scheduling dashboard and you get an alert when it’s decided. Pending requests count against your balance until then.</p>
        </div>
        <div className="w-full md:w-48 h-32 bg-surface-container-highest rounded-xl overflow-hidden shadow-inner flex items-center justify-center">
          <CalendarDays className="text-primary/20 w-16 h-16" />
        </div>
      </div>
      <button type="button" onClick={() => onNavigate('new-request')} className="fixed bottom-28 right-6 md:right-12 z-50 bg-primary text-white flex items-center gap-3 px-6 py-4 rounded-xl shadow-[0px_20px_40px_rgba(0,49,120,0.25)] hover:scale-105 active:scale-95 transition-all">
        <Plus size={24} />
        <span className="font-headline font-bold tracking-tight">Request Time Off</span>
      </button>
    </Layout>
  );
}
