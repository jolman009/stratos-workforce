import { Umbrella, Stethoscope, User, CalendarDays, Activity, ChevronRight } from 'lucide-react';
import { TimeOffRequest } from '../types';

interface BalanceCardProps {
  type: 'Vacation' | 'Sick' | 'Personal';
  balance: number;
  maxBalance: number;
  expiry?: string;
  description?: string;
  variant?: 'large' | 'small' | 'wide';
}

export function BalanceCard({ type, balance, maxBalance, expiry, description, variant = 'small' }: BalanceCardProps) {
  const progress = Math.min((balance / maxBalance) * 100, 100);

  if (variant === 'large') {
    return (
      <div className="bg-primary-container rounded-xl p-8 text-white relative overflow-hidden group shadow-lg">
        <div className="relative z-10">
          <Umbrella className="w-10 h-10 mb-4 opacity-80" />
          <h3 className="font-headline text-lg font-bold opacity-90">{type}</h3>
          <div className="flex items-baseline gap-2 mt-2">
            <span className="text-5xl font-black tracking-tighter">{balance}</span>
            <span className="text-xl font-medium opacity-70 tracking-tight">/ {maxBalance} days</span>
          </div>
          <div className="mt-8 space-y-2">
            <div className="h-2 w-full bg-white/20 rounded-full overflow-hidden">
              <div 
                className="bg-white h-full transition-all duration-1000 ease-out" 
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            <p className="text-xs font-medium text-on-primary-container/80">{Math.round(progress)}% of annual allowance accrued</p>
          </div>
          {expiry && <p className="mt-6 text-sm font-medium text-on-primary-container">Expires {expiry}</p>}
        </div>
        <div className="absolute top-0 right-0 w-full h-full opacity-20 pointer-events-none bg-gradient-to-br from-primary-container via-transparent to-black"></div>
      </div>
    );
  }

  if (variant === 'wide') {
    return (
      <div className="bg-white rounded-xl p-6 shadow-[0px_20px_40px_rgba(7,30,39,0.06)] border border-outline-variant/10">
        <User className="text-tertiary w-8 h-8 mb-3" />
        <h3 className="font-headline text-on-surface-variant font-bold text-sm uppercase tracking-widest">{type}</h3>
        <div className="flex items-baseline gap-1 mt-1">
          <span className="text-4xl font-extrabold text-on-surface tracking-tighter">{balance}</span>
          <span className="text-sm font-medium text-on-surface-variant">/ {maxBalance} days</span>
        </div>
        <div className="mt-6 h-1.5 w-full bg-surface-container rounded-full overflow-hidden">
          <div 
            className="bg-tertiary h-full transition-all duration-1000 ease-out" 
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        {description && <p className="mt-6 text-xs text-on-surface-variant leading-relaxed">{description}</p>}
      </div>
    );
  }

  return (
    <div className="bg-surface-container-highest rounded-xl p-6 border-l-4 border-secondary shadow-sm">
      <Stethoscope className="text-secondary w-8 h-8 mb-3" />
      <h3 className="font-headline text-on-surface-variant font-bold text-sm uppercase tracking-widest">{type}</h3>
      <div className="flex items-baseline gap-1 mt-1">
        <span className="text-4xl font-extrabold text-on-surface tracking-tighter">{balance}</span>
        <span className="text-sm font-medium text-on-surface-variant">/ {maxBalance} days</span>
      </div>
      <div className="mt-8 h-1.5 w-full bg-surface-container rounded-full overflow-hidden">
        <div 
          className="bg-secondary h-full transition-all duration-1000 ease-out" 
          style={{ width: `${progress}%` }}
        ></div>
      </div>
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
