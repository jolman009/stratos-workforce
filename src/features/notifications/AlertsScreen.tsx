import { ReactNode } from 'react';
import Layout from '../../components/Layout';
import { FilterChips } from '../../components/FilterChips';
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
      <div className="mb-6">
        <FilterChips label="Filter alerts" options={ALERT_FILTERS} value={filter} onChange={onFilterChange} counts={counts} countLabel="unread" />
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
