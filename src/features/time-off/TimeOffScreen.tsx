import { ReactNode } from 'react';
import { CalendarDays, Plus } from 'lucide-react';
import Layout from '../../components/Layout';
import { BalanceCard, RequestItem } from '../../components/TimeOff';
import { BALANCE_LIMITS } from '../../appState';
import { Screen, User } from '../../types';
import type { TimeOffController } from './useTimeOff';

interface TimeOffScreenProps {
  banner?: ReactNode;
  onNavigate: (screen: Screen) => void;
  timeOff: Pick<TimeOffController, 'balances' | 'requests' | 'lastSubmitted' | 'cancel'>;
  user: User;
}

/** Time Off: balances and the worker's requests with their status. */
export function TimeOffScreen({ banner, onNavigate, timeOff, user }: TimeOffScreenProps) {
  const { balances, requests, lastSubmitted, cancel } = timeOff;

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
          <button type="button" onClick={() => onNavigate('request-submitted')} className="text-primary font-bold text-sm hover:underline transition-all" disabled={!lastSubmitted}>
            {lastSubmitted ? 'Latest Submission' : 'No recent submission'}
          </button>
        </div>
        <div className="space-y-4">
          {requests.length === 0 && <p className="text-sm text-on-surface-variant">No time off yet. Requests you send appear here with their status.</p>}
          {requests.map((request) => (
            <RequestItem key={request.id} request={request} onCancel={cancel} />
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
