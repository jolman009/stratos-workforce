import type { AlertCategory, Notification, Screen } from '../../types';

/** The chips at the top of the Alerts screen. */
export type AlertFilter = 'all' | 'unread' | AlertCategory;

export const ALERT_FILTERS: { id: AlertFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'shift-changes', label: 'Shift changes' },
  { id: 'time-off', label: 'Time off' },
];

const CATEGORY_OF_SCREEN: Partial<Record<Screen, AlertCategory>> = {
  'shift-changes': 'shift-changes',
  'time-off': 'time-off',
  'time-off-detail': 'time-off',
};

/** An alert's category; older (local) alerts without one go by the screen they open. */
export function categoryOf(n: Notification): AlertCategory {
  return n.category ?? CATEGORY_OF_SCREEN[n.action?.targetScreen ?? 'schedule'] ?? 'schedule';
}

export function filterAlerts(list: Notification[], filter: AlertFilter): Notification[] {
  if (filter === 'all') return list;
  if (filter === 'unread') return list.filter((n) => n.unread);
  return list.filter((n) => categoryOf(n) === filter);
}

/** Unread alerts per chip ("All" and "Unread" both count every unread alert). */
export function unreadByFilter(list: Notification[]): Record<AlertFilter, number> {
  const counts: Record<AlertFilter, number> = { all: 0, unread: 0, schedule: 0, 'shift-changes': 0, 'time-off': 0 };
  for (const n of list) {
    if (!n.unread) continue;
    counts.all += 1;
    counts.unread += 1;
    counts[categoryOf(n)] += 1;
  }
  return counts;
}

/** What to say when a filter has nothing in it. */
export function emptyMessage(filter: AlertFilter): string {
  switch (filter) {
    case 'unread':
      return 'You’re all caught up. No unread alerts.';
    case 'schedule':
      return 'No schedule alerts. New, changed and removed shifts show up here.';
    case 'shift-changes':
      return 'No shift-change alerts. Open shifts, pickups and swaps show up here.';
    case 'time-off':
      return 'No time-off alerts. Your manager’s decisions show up here.';
    default:
      return 'No alerts yet. Schedule changes and time-off decisions from your manager show up here.';
  }
}
