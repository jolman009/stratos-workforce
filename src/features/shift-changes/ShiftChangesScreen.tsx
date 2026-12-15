import { ReactNode } from 'react';
import { ArrowLeftRight, CalendarPlus, Check, X } from 'lucide-react';
import Layout from '../../components/Layout';
import { Screen, ShiftChangeRequest, ShiftChangeStatus, ShiftSummary, User } from '../../types';
import { FOCUS_RING, useScrollToFocus } from '../../lib/useScrollToFocus';
import { findShiftChangeFocus, type ShiftChangesController } from './useShiftChanges';

interface ShiftChangesScreenProps {
  banner?: ReactNode;
  /** Set when an alert opened this screen: the shift whose request (or open shift) to point out. */
  focusShiftId?: string | null;
  onNavigate: (screen: Screen) => void;
  shiftChanges: Pick<ShiftChangesController, 'openShifts' | 'requests' | 'busyId' | 'pickUp' | 'cancel' | 'respond'>;
  user: User;
}

const STATUS_STYLE: Record<ShiftChangeStatus, string> = {
  'Waiting for coworker': 'bg-surface-container-highest text-on-surface-variant',
  Pending: 'bg-primary-fixed text-primary',
  Approved: 'bg-secondary-container text-on-secondary-container',
  Denied: 'bg-error/10 text-error',
  Declined: 'bg-error/10 text-error',
  Cancelled: 'bg-surface-container-highest text-outline',
};

function ShiftLine({ label, shift }: { label: string; shift: ShiftSummary | null }) {
  return (
    <p className="text-sm text-on-surface-variant">
      <span className="font-semibold text-on-surface">{label}:</span>{' '}
      {shift ? `${shift.name}, ${shift.day} ${shift.date}, ${shift.time}` : 'a shift that was removed from the schedule'}
    </p>
  );
}

interface RequestCardProps {
  key?: string;
  request: ShiftChangeRequest;
  busy: boolean;
  highlight?: boolean;
  onCancel: () => void;
  onRespond: (accept: boolean) => void;
}

function RequestCard({ request, busy, highlight = false, onCancel, onRespond }: RequestCardProps) {
  return (
    <div
      data-focus={highlight ? 'true' : undefined}
      aria-current={highlight ? 'true' : undefined}
      className={`bg-surface-container-lowest rounded-xl p-5 border border-outline-variant/10 space-y-2 ${highlight ? FOCUS_RING : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <h4 className="font-headline font-bold text-on-surface">{request.title}</h4>
        <span className={`shrink-0 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-tighter ${request.canRespond ? 'bg-error/10 text-error' : STATUS_STYLE[request.status]}`}>{request.canRespond ? 'Your answer' : request.status}</span>
      </div>
      {request.type === 'Swap' && <ShiftLine label="You give" shift={request.gives} />}
      <ShiftLine label={request.type === 'Swap' ? 'You get' : 'Shift'} shift={request.gets} />
      {request.note && <p className="text-sm text-on-surface-variant italic">“{request.note}”</p>}
      {request.decisionNote && (
        <p className="text-sm text-on-surface-variant">
          {request.decidedBy ? `${request.decidedBy}: ` : ''}“{request.decisionNote}”
        </p>
      )}
      {request.canRespond && (
        <div className="flex gap-3 pt-2">
          <button type="button" disabled={busy} onClick={() => onRespond(true)} className="flex-1 py-3 bg-primary text-on-primary rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50">
            <Check size={18} /> Accept
          </button>
          <button type="button" disabled={busy} onClick={() => onRespond(false)} className="flex-1 py-3 bg-surface-container-high text-on-surface rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50">
            <X size={18} /> Decline
          </button>
        </div>
      )}
      {request.canCancel && (
        <button type="button" disabled={busy} onClick={onCancel} className="text-sm font-bold text-error hover:underline disabled:opacity-50">
          Withdraw request
        </button>
      )}
    </div>
  );
}

/**
 * Shift Changes: swap requests waiting for my answer, open shifts I can ask to pick up,
 * and the pickups and swaps I've asked for, with their status.
 */
export function ShiftChangesScreen({ banner, focusShiftId, onNavigate, shiftChanges, user }: ShiftChangesScreenProps) {
  const { openShifts, requests, busyId, pickUp, cancel, respond } = shiftChanges;
  const toAnswer = requests.filter((r) => r.canRespond);
  const mine = requests.filter((r) => !r.canRespond);
  const pendingPickup = (id: string | null) => requests.find((r) => r.id === id);
  const focus = findShiftChangeFocus(requests, openShifts, focusShiftId);
  const isFocused = (kind: 'request' | 'open-shift', id: string) => focus?.kind === kind && focus.id === id;
  useScrollToFocus(focus ? `${focus.kind}:${focus.id}` : null);

  return (
    <Layout currentScreen="schedule" onNavigate={onNavigate} user={user} title="Shift Changes" banner={banner}>
      <section className="mt-4 mb-8">
        <p className="font-headline text-on-surface-variant font-medium tracking-wide mb-1">PICKUPS AND SWAPS</p>
        <h2 className="font-headline text-primary font-extrabold text-3xl tracking-tighter">Change your shifts.</h2>
        <p className="text-sm text-on-surface-variant mt-2">
          Your manager approves every pickup and swap. To swap or call out of one of your own shifts, tap it on the{' '}
          <button type="button" onClick={() => onNavigate('schedule')} className="font-bold text-primary hover:underline">
            Schedule
          </button>
          .
        </p>
      </section>

      {focusShiftId && !focus && (
        <p role="status" className="mb-6 rounded-xl bg-surface-container-high px-4 py-3 text-sm text-on-surface-variant">
          That request or open shift isn’t here anymore. It may have been filled, withdrawn or decided already.
        </p>
      )}

      {toAnswer.length > 0 && (
        <section className="mb-10 space-y-4">
          <h3 className="font-headline text-xl font-bold text-on-surface flex items-center gap-2">
            <ArrowLeftRight size={20} className="text-primary" /> Needs your answer
          </h3>
          {toAnswer.map((r) => (
            <RequestCard key={r.id} request={r} busy={busyId === r.id} highlight={isFocused('request', r.id)} onCancel={() => void cancel(r)} onRespond={(accept) => void respond(r, accept)} />
          ))}
        </section>
      )}

      <section className="mb-10 space-y-4">
        <h3 className="font-headline text-xl font-bold text-on-surface flex items-center gap-2">
          <CalendarPlus size={20} className="text-primary" /> Open shifts
        </h3>
        {openShifts.length === 0 && <p className="text-sm text-on-surface-variant">No open shifts in the next two weeks.</p>}
        {openShifts.map((shift) => {
          const request = pendingPickup(shift.myRequestId);
          return (
            <div
              key={shift.id}
              data-focus={isFocused('open-shift', shift.id) ? 'true' : undefined}
              aria-current={isFocused('open-shift', shift.id) ? 'true' : undefined}
              className={`bg-surface-container-low rounded-xl p-5 flex items-center justify-between gap-4 ${isFocused('open-shift', shift.id) ? FOCUS_RING : ''}`}
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-lg flex flex-col items-center justify-center bg-surface-container-highest text-primary">
                  <span className="text-[10px] font-bold uppercase">{shift.day}</span>
                  <span className="text-lg font-extrabold leading-none">{shift.date.split(' ')[1]}</span>
                </div>
                <div>
                  <h4 className="font-bold text-on-surface">{shift.time}</h4>
                  <p className="text-xs text-on-surface-variant">
                    {shift.name}
                    {shift.spotsOpen > 1 ? ` · ${shift.spotsOpen} spots open` : ''}
                  </p>
                </div>
              </div>
              {shift.myRequestId ? (
                <div className="text-right">
                  <span className="block text-[10px] font-bold uppercase tracking-tighter text-primary">Requested</span>
                  {request?.canCancel && (
                    <button type="button" disabled={busyId === request.id} onClick={() => void cancel(request)} className="text-xs font-bold text-error hover:underline disabled:opacity-50">
                      Withdraw
                    </button>
                  )}
                </div>
              ) : (
                <button type="button" disabled={busyId === shift.id} onClick={() => void pickUp(shift)} className="px-4 py-2 bg-secondary text-on-secondary rounded-xl font-bold text-sm disabled:opacity-50">
                  Pick up
                </button>
              )}
            </div>
          );
        })}
      </section>

      <section className="mb-10 space-y-4">
        <h3 className="font-headline text-xl font-bold text-on-surface">Your requests</h3>
        {mine.length === 0 && <p className="text-sm text-on-surface-variant">No pickups or swaps yet. Requests you send appear here with their status.</p>}
        {mine.map((r) => (
          <RequestCard key={r.id} request={r} busy={busyId === r.id} highlight={isFocused('request', r.id)} onCancel={() => void cancel(r)} onRespond={(accept) => void respond(r, accept)} />
        ))}
      </section>
    </Layout>
  );
}
