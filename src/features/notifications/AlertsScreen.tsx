import { ReactNode } from 'react';
import Layout from '../../components/Layout';
import { NotificationItem } from '../../components/NotificationItem';
import { Notification, Screen, User } from '../../types';
import { ALERT_FILTERS, type AlertFilter, emptyMessage, filterAlerts, unreadByFilter } from './alertFilters';

interface AlertsScreenProps {
  banner?: ReactNode;
  notifications: Notification[];
  unreadCount: number;
  filter: AlertFilter;
  onFilterChange: (filter: AlertFilter) => void;
  onNavigate: (screen: Screen) => void;
  onAction: (notification: Notification) => void | Promise<void>;
  onOpen: (notification: Notification) => void | Promise<void>;
  onToggleRead: (notification: Notification) => void | Promise<void>;
  onMarkAllRead?: () => void | Promise<void>;
  user: User;
}

/**
 * Alerts: filter chips (All, Unread, Schedule, Shift changes, Time off), then new alerts and
 * earlier ones. Tapping an alert marks it read and opens the exact shift or request it's about.
 */
export function AlertsScreen({
  banner,
  notifications,
  unreadCount,
  filter,
  onFilterChange,
  onNavigate,
  onAction,
  onOpen,
  onToggleRead,
  onMarkAllRead,
  user,
}: AlertsScreenProps) {
  const counts = unreadByFilter(notifications);
  const shown = filterAlerts(notifications, filter);
  const unreadShown = shown.filter((n) => n.unread);
  const readShown = shown.filter((n) => !n.unread);
  const item = (n: Notification) => <NotificationItem key={n.id} notification={n} onAction={onAction} onOpen={onOpen} onToggleRead={onToggleRead} />;

  return (
    <Layout currentScreen="alerts" onNavigate={onNavigate} user={user} title="Notifications" banner={banner}>
      <div role="tablist" aria-label="Filter alerts" className="-mx-1 mb-6 flex gap-2 overflow-x-auto no-scrollbar px-1 pb-1">
        {ALERT_FILTERS.map(({ id, label }) => {
          const active = filter === id;
          const count = counts[id];
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onFilterChange(id)}
              className={`shrink-0 flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                active ? 'bg-primary text-on-primary' : 'bg-surface-container-high text-on-surface-variant hover:bg-surface-container-highest'
              }`}
            >
              {label}
              {count > 0 && (
                <span className={`rounded-full px-1.5 min-w-[1.25rem] text-center text-[10px] leading-4 ${active ? 'bg-on-primary/20 text-on-primary' : 'bg-primary/10 text-primary'}`}>
                  {count}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </button>
          );
        })}
      </div>

      {shown.length === 0 && <p className="text-sm text-on-surface-variant mb-10">{emptyMessage(filter)}</p>}

      {unreadShown.length > 0 && (
        <div className="mb-10">
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-headline font-extrabold text-primary tracking-tight text-xl">New</h2>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && onMarkAllRead && (
                <button type="button" onClick={() => void onMarkAllRead()} className="text-xs font-bold text-primary hover:underline">
                  Mark all read
                </button>
              )}
              <span className="bg-primary text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-widest">{unreadShown.length} Unread</span>
            </div>
          </div>
          <div className="space-y-4">{unreadShown.map(item)}</div>
        </div>
      )}

      {readShown.length > 0 && (
        <div>
          <h2 className="font-headline font-extrabold text-on-surface-variant tracking-tight text-lg mb-6">{unreadShown.length > 0 ? 'Earlier' : 'Read'}</h2>
          <div className="space-y-4">{readShown.map(item)}</div>
        </div>
      )}
    </Layout>
  );
}
