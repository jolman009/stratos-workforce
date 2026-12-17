export type Screen = 'login' | 'dashboard' | 'history' | 'clock-session' | 'schedule' | 'shift-changes' | 'time-off' | 'time-off-detail' | 'new-request' | 'alerts' | 'profile' | 'request-submitted';
export type LeaveType = 'Vacation' | 'Sick' | 'Personal' | 'Bereavement' | 'Other';

export interface LoginFormState {
  employeeId: string;
  password: string;
}

export interface TimeOffFormState {
  type: LeaveType;
  startDate: string;
  endDate: string;
  notes: string;
}

export interface AppSettings {
  notificationsEnabled: boolean;
  darkMode: boolean;
}

export interface ClockState {
  isClockedIn: boolean;
  lastClockInAt: string | null;
  lastResumedAt: string | null;
  accumulatedWorkSeconds: number;
  isBreakActive: boolean;
  breakStartedAt: string | null;
  accumulatedBreakSeconds: number;
}

export interface Shift {
  id: string;
  date: string;
  day: string;
  location: string;
  status: 'Completed' | 'Upcoming' | 'In Progress';
  startTime: string;
  endTime: string;
  break: string;
  total: string;
  teamLeader?: string;
  /** When the shift starts (ISO, UTC). Only set for shifts from the admin dashboard. */
  startUtc?: string;
  /** When the shift ends (ISO, UTC). Only set for shifts from the admin dashboard. */
  endUtc?: string;
  /** The shift's own id (`id` is the worker's assignment to it). Alerts link to shifts by this. */
  shiftId?: string;
}

export interface TimeOffRequest {
  id: string;
  type: LeaveType;
  title: string;
  dates: string;
  duration: string;
  businessDays: number;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  /** Who approved or denied it. */
  approver?: string;
  submissionDate: string;
  notes?: string;
  /** The manager's note with the decision. */
  decisionNote?: string;
  /** The worker can still withdraw it. */
  canCancel?: boolean;
  /** Who asked for it: the worker in this app, or the manager added it. */
  source?: 'app' | 'manager';
  /** Rules a pending request breaks, in words. They never block it; the manager sees them too. */
  warnings?: string[];
  /** Business local dates (YYYY-MM-DD), both days included. */
  startDate?: string;
  endDate?: string;
  /** When it was asked for, decided and cancelled (ISO). */
  submittedAt?: string;
  decidedAt?: string;
  cancelledAt?: string;
  /** My shifts during pending or approved time off: approving doesn't take me off them. */
  scheduledShifts?: (ShiftSummary & { assignmentId: string })[];
}

/** Which part of the app an alert is about; the Alerts screen filters by it. */
export type AlertCategory = 'schedule' | 'shift-changes' | 'time-off';

export interface Notification {
  id: string;
  /** Set for alerts from the admin dashboard. */
  category?: AlertCategory;
  type: 'approval' | 'reminder' | 'update';
  title: string;
  message: string;
  time: string;
  unread: boolean;
  action?: {
    label: string;
    type: 'view' | 'start' | 'open';
    targetScreen?: Screen;
    /** The item to open on that screen: a time-off request id, or a shift id on Schedule and Shift Changes. */
    targetId?: string;
  };
}

export interface User {
  name: string;
  id: string;
  email: string;
  phone: string;
  photoUrl: string;
}

export interface PersistedState {
  isAuthenticated: boolean;
  user: User;
  shifts: Shift[];
  upcomingShifts: Shift[];
  timeOffRequests: TimeOffRequest[];
  notifications: Notification[];
  settings: AppSettings;
  clockState: ClockState;
  lastSubmittedRequestId: string | null;
}

/** A shift as the Shift Changes screens show it, in the business's time zone. */
export interface ShiftSummary {
  id: string;
  name: string;
  /** "MON" */
  day: string;
  /** "Dec 18" */
  date: string;
  /** "07:00 AM - 03:00 PM" */
  time: string;
  startUtc: string;
}

/** A shift that still needs people, which the worker can ask to pick up. */
export interface OpenShift extends ShiftSummary {
  spotsOpen: number;
  /** Set when the worker already asked for it (the request is pending). */
  myRequestId: string | null;
}

/** A coworker's shift the worker could swap one of theirs for. */
export interface SwapOption {
  assignmentId: string;
  coworker: string;
  shift: ShiftSummary;
}

export type ShiftChangeStatus = 'Waiting for coworker' | 'Pending' | 'Approved' | 'Denied' | 'Declined' | 'Cancelled';

/** A pickup or swap request: one the worker sent, or a swap a coworker asked them for. */
export interface ShiftChangeRequest {
  id: string;
  type: 'Pickup' | 'Swap';
  status: ShiftChangeStatus;
  direction: 'outgoing' | 'incoming';
  title: string;
  /** What the worker gives up in a swap (null if that shift was removed meanwhile). */
  gives: ShiftSummary | null;
  /** What the worker gets: the open shift, or the other person's shift in a swap. */
  gets: ShiftSummary | null;
  note?: string;
  decisionNote?: string;
  decidedBy?: string;
  canCancel: boolean;
  canRespond: boolean;
}

/** One clock-in → clock-out (a "session"), as recorded by the admin server. Times are ISO, UTC. */
export interface ClockSession {
  /** The clock-in punch's id. */
  id: string;
  clockInAt: string;
  /** Null while still clocked in. */
  clockOutAt: string | null;
  open: boolean;
  onBreak: boolean;
  workedMinutes: number;
  breakMinutes: number;
  /** Each break in order; `endAt` is null while the break is running. */
  breaks: { startAt: string; endAt: string | null; minutes: number }[];
  /** The scheduled shift this clock-in counted toward, or null when it was off-schedule. */
  shift: { name: string; startUtc: string; endUtc: string } | null;
  /** Positive: clocked in after the shift started. Null without a shift. */
  lateMinutes: number | null;
  /** Positive: clocked out before the shift ended. Null without a shift or while clocked in. */
  leftEarlyMinutes: number | null;
  /** Set when a manager last fixed this clock-in on the admin site. */
  edit: { at: string; by: string; reason: string } | null;
  /** Every tap, oldest first. */
  punches: { id: string; type: 'CLOCK_IN' | 'BREAK_START' | 'BREAK_END' | 'CLOCK_OUT'; atUtc: string }[];
}
