import { useCallback, useState } from 'react';
import { fetchAlerts, markAllAlertsRead, setAlertRead } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { Notification } from '../../types';
import type { AlertFilter } from './alertFilters';

/** The worker's alerts inbox, kept in the admin dashboard. Read marks are saved there too. */
export function useAlerts({ feedback }: { feedback: Pick<Feedback, 'showError'> }) {
  const { showError } = feedback;
  const [notifications, setNotifications] = useState<Notification[]>([]);
  // Kept here (not in the screen) so the chosen filter is still on when the worker comes back from an alert.
  const [filter, setFilter] = useState<AlertFilter>('all');

  const refresh = useCallback(async () => {
    try {
      setNotifications(await fetchAlerts());
    } catch (error) {
      showError('Could not load your alerts.', error);
    }
  }, [showError]);

  /** Shows the change right away, and puts it back if the server says no. */
  const setRead = async (notification: Notification, read: boolean) => {
    if (notification.unread === !read) return;
    const apply = (unread: boolean) => setNotifications((prev) => prev.map((n) => (n.id === notification.id ? { ...n, unread } : n)));
    apply(!read);
    try {
      await setAlertRead(notification.id, read);
    } catch (error) {
      apply(read);
      showError(read ? 'Could not mark the alert as read.' : 'Could not mark the alert as unread.', error);
    }
  };

  const markRead = (notification: Notification) => setRead(notification, true);
  const toggleRead = (notification: Notification) => setRead(notification, notification.unread);

  const markAllRead = async () => {
    const before = notifications;
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    try {
      await markAllAlertsRead();
    } catch (error) {
      setNotifications(before);
      showError('Could not mark alerts as read.', error);
    }
  };

  const reset = () => {
    setNotifications([]);
    setFilter('all');
  };
  const unreadCount = notifications.filter((n) => n.unread).length;

  return { notifications, unreadCount, filter, setFilter, refresh, markRead, toggleRead, markAllRead, reset };
}

export type AlertsController = ReturnType<typeof useAlerts>;
