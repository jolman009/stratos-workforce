import { Umbrella, Stethoscope, User, CalendarDays, Activity, ChevronRight } from 'lucide-react';
import type { LeaveBalance } from '../api/admin';
import { TimeOffRequest } from '../types';

interface BalanceCardProps {
  balance: LeaveBalance & { allowance: number; left: number };
  /** "Resets Jan 1, 2027". */
  resets?: string;
  description?: string;
  variant?: 'large' | 'small' | 'wide';
}

/** "4 used · 2 waiting" for the card. */
function usageText(b: LeaveBalance) {
  const parts = [`${b.used} used`];
  if (b.pending) parts.push(`${b.pending} waiting for approval`);
  return parts.join(' · ');
}

/** One leave type's days left this year, from the business's allowance. Going over shows "N over". */
export function BalanceCard({ balance, resets, description, variant = 'small' }: BalanceCardProps) {
  const { type, allowance, left } = balance;
  const over = left < 0;
  const shown = Math.abs(left);
  const progress = allowance > 0 ? Math.min((Math.max(left, 0) / allowance) * 100, 100) : 0;
  const unit = over ? `${shown === 1 ? 'day' : 'days'} over ${allowance}` : `/ ${allowance} days`;

  if (variant === 'large') {
    return (
      <div className="bg-primary-container rounded-xl p-8 text-white relative overflow-hidden group shadow-lg">
        <div className="relative z-10">
          <Umbrella className="w-10 h-10 mb-4 opacity-80" />
          <h3 className="font-headline text-lg font-bold opacity-90">{type}</h3>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-5xl font-black tracking-tighter">{shown}</span>
            <span className="text-xl font-medium opacity-70 tracking-tight">{unit}</span>
          </div>
          <div className="mt-8 space-y-2">
            <div className="h-2 w-full bg-white/20 rounded-full overflow-hidden">
              <div className="bg-white h-full transition-all duration-1000 ease-out" style={{ width: `${progress}%` }}></div>
            </div>
            <p className="text-xs font-medium text-on-primary-container/80">{usageText(balance)}</p>
          </div>
          {resets && <p className="mt-6 text-sm font-medium text-on-primary-container">{resets}</p>}
        </div>
        <div className="absolute top-0 right-0 w-full h-full opacity-20 pointer-events-none bg-gradient-to-br from-primary-container via-transparent to-black"></div>
      </div>
    );
  }

  const Icon = variant === 'wide' ? User : type === 'Sick' ? Stethoscope : CalendarDays;
  return (
    <div
      className={
        variant === 'wide'
          ? 'bg-white rounded-xl p-6 shadow-[0px_20px_40px_rgba(7,30,39,0.06)] border border-outline-variant/10'
          : 'bg-surface-container-highest rounded-xl p-6 border-l-4 border-secondary shadow-sm'
      }
    >
      <Icon className={`${variant === 'wide' ? 'text-tertiary' : 'text-secondary'} w-8 h-8 mb-3`} />
      <h3 className="font-headline text-on-surface-variant font-bold text-sm uppercase tracking-widest">{type}</h3>
      <div className="flex items-baseline gap-1 mt-1">
        <span className={`text-4xl font-extrabold tracking-tighter ${over ? 'text-error' : 'text-on-surface'}`}>{shown}</span>
        <span className="text-sm font-medium text-on-surface-variant">{unit}</span>
      </div>
      <div className="mt-6 h-1.5 w-full bg-surface-container rounded-full overflow-hidden">
        <div className={`${variant === 'wide' ? 'bg-tertiary' : 'bg-secondary'} h-full transition-all duration-1000 ease-out`} style={{ width: `${progress}%` }}></div>
      </div>
      <p className="mt-3 text-xs text-on-surface-variant">{usageText(balance)}</p>
      {description && <p className="mt-3 text-xs text-on-surface-variant leading-relaxed">{description}</p>}
    </div>
  );
}

export const STATUS_STYLE: Record<TimeOffRequest['status'], { pill: string; dot: string; text: string }> = {
  Pending: { pill: 'bg-surface-container-highest', dot: 'bg-primary animate-pulse', text: 'text-primary' },
  Approved: { pill: 'bg-secondary-container', dot: 'bg-secondary', text: 'text-on-secondary-container' },
  Rejected: { pill: 'bg-error/10', dot: 'bg-error', text: 'text-error' },
  Cancelled: { pill: 'bg-surface-container', dot: 'bg-outline', text: 'text-on-surface-variant' },
};

/** The status as the worker reads it ("Denied" rather than the internal "Rejected"). */
export const statusLabel = (status: TimeOffRequest['status']) => (status === 'Rejected' ? 'Denied' : status);

export function StatusPill({ status }: { status: TimeOffRequest['status'] }) {
  const style = STATUS_STYLE[status];
  return (
    <div className={`flex items-center gap-2 px-3 py-1 rounded-full ${style.pill}`}>
      <div className={`w-2 h-2 rounded-full ${style.dot}`}></div>
      <span className={`text-xs font-bold uppercase tracking-widest ${style.text}`}>{statusLabel(status)}</span>
    </div>
  );
}

interface RequestItemProps {
  request: TimeOffRequest;
  key?: string | number;
  onCancel?: (request: TimeOffRequest) => void | Promise<void>;
  /** Open the request's detail screen. */
  onOpen?: (request: TimeOffRequest) => void;
}

export function RequestItem({ request, onCancel, onOpen }: RequestItemProps) {
  const decided = request.status === 'Approved' || request.status === 'Rejected';
  const shiftCount = request.scheduledShifts?.length ?? 0;

  return (
    <div className="group bg-surface-container-low hover:bg-surface-container transition-all duration-300 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
      <button
        type="button"
        disabled={!onOpen}
        onClick={() => onOpen?.(request)}
        aria-label={onOpen ? `${request.title}, ${request.dates}, ${statusLabel(request.status)}: see details` : undefined}
        className="flex items-center gap-5 text-left flex-1 disabled:cursor-default"
      >
        <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${request.status === 'Approved' ? 'text-secondary' : 'text-primary'} bg-surface-container-highest`}>
          {request.type === 'Sick' ? <Activity size={24} /> : <CalendarDays size={24} />}
        </div>
        <div>
          <h4 className="font-bold text-on-surface">{request.title}</h4>
          <p className="text-sm text-on-surface-variant font-medium">{request.dates} • {request.duration}</p>
          {decided && request.approver && (
            <p className="text-xs text-on-surface-variant mt-1">
              {request.status === 'Approved' ? 'Approved' : 'Denied'} by {request.approver}
              {request.decisionNote ? `: “${request.decisionNote}”` : ''}
            </p>
          )}
          {shiftCount > 0 && (
            <p className="text-xs font-semibold text-error mt-1">
              You’re still on {shiftCount} shift{shiftCount === 1 ? '' : 's'} during this time
            </p>
          )}
        </div>
        {onOpen && <ChevronRight size={18} className="text-outline ml-auto md:ml-2 shrink-0" />}
      </button>
      <div className="flex items-center justify-between md:justify-end gap-4">
        {request.canCancel && onCancel && (
          <button
            type="button"
            onClick={() => void onCancel(request)}
            className="text-xs font-bold text-on-surface-variant hover:text-error hover:underline transition-colors"
          >
            Cancel request
          </button>
        )}
        <StatusPill status={request.status} />
      </div>
    </div>
  );
}
