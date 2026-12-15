import { useCallback, useState } from 'react';
import { fetchAlerts, markAlertRead, markAllAlertsRead } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { Notification } from '../../types';

/** The worker's alerts inbox, kept in the admin dashboard. Read marks are saved there too. */
export function useAlerts({ feedback }: { feedback: Pick<Feedback, 'showError'> }) {
  const { showError } = feedback;
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const refresh = useCallback(async () => {
    try {
      setNotifications(await fetchAlerts());
    } catch (error) {
      showError('Could not load your alerts.', error);
    }
  }, [showError]);

  /** Shows it as read right away, and puts it back if the server says no. */
  const markRead = async (notification: Notification) => {
    if (!notification.unread) return;
    setNotifications((prev) => prev.map((n) => (n.id === notification.id ? { ...n, unread: false } : n)));
    try {
      await markAlertRead(notification.id);
    } catch (error) {
      setNotifications((prev) => prev.map((n) => (n.id === notification.id ? { ...n, unread: true } : n)));
      showError('Could not mark the alert as read.', error);
    }
  };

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

  const reset = () => setNotifications([]);
  const unreadCount = notifications.filter((n) => n.unread).length;

  return { notifications, unreadCount, refresh, markRead, markAllRead, reset };
}
