import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { AdminApiError, dropSignIn, fetchMe, getSupabase, isGoogleSignInOn, signIn, signOut, startGoogleSignIn, type Me } from './api/admin';
import { readGoogleReturn } from './lib/googleSignIn';
import { useFeedback } from './lib/feedback';
import { useLiveSync } from './lib/useLiveSync';
import { useScreen } from './lib/useScreen';
import { resyncPush, turnOffForSignOut } from './lib/push';
import { LoginScreen } from './features/auth/LoginScreen';
import { DashboardScreen } from './features/clock/DashboardScreen';
import { useClock } from './features/clock/useClock';
import { AlertsScreen } from './features/notifications/AlertsScreen';
import { useAlerts } from './features/notifications/useAlerts';
import { ProfileScreen } from './features/profile/ProfileScreen';
import { useProfile } from './features/profile/useProfile';
import { ClockHistoryScreen } from './features/clock-history/ClockHistoryScreen';
import { ClockSessionScreen } from './features/clock-history/ClockSessionScreen';
import { useClockHistory } from './features/clock-history/useClockHistory';
import { ScheduleScreen } from './features/schedule/ScheduleScreen';
import { useShifts } from './features/schedule/useShifts';
import { ShiftChangesScreen } from './features/shift-changes/ShiftChangesScreen';
import { useShiftChanges } from './features/shift-changes/useShiftChanges';
import { NewRequestScreen } from './features/time-off/NewRequestScreen';
import { RequestSubmittedScreen } from './features/time-off/RequestSubmittedScreen';
import { TimeOffDetailScreen } from './features/time-off/TimeOffDetailScreen';
import { TimeOffScreen } from './features/time-off/TimeOffScreen';
import { useTimeOff } from './features/time-off/useTimeOff';
import { Notification, Screen } from './types';

/** Back from Google? Read once as the page loads, before supabase-js and the screen name use the address. */
const googleReturn = readGoogleReturn(window.location.href);
if (googleReturn.cleanUrl) window.history.replaceState(window.history.state, '', googleReturn.cleanUrl);

/**
 * The app shell: who is signed in, which screen is showing, and keeping data fresh.
 * Each feature (clock, schedule, shift changes, time off, alerts, profile) keeps its own data and actions
 * in a hook under src/features/, and its screens next to it.
 */
export default function StratosApp() {
  // Signed in = a Supabase session for a worker account in the admin dashboard (checked on load).
  const [me, setMe] = useState<Me | null>(null);
  const isAuthenticated = me !== null;
  const [loginError, setLoginError] = useState(googleReturn.error);
  const [isSigningIn, setIsSigningIn] = useState(googleReturn.signedIn);
  const [googleOn, setGoogleOn] = useState(false);

  const { currentScreen, navigateTo } = useScreen(isAuthenticated);
  const feedback = useFeedback();
  const banner = feedback.banner;

  const shifts = useShifts({ feedback });
  const clockHistory = useClockHistory({ feedback });
  const clock = useClock({ feedback, onClockedOut: () => void clockHistory.refresh() });
  const timeOff = useTimeOff({ feedback, tz: me?.tz, onSubmitted: () => navigateTo('request-submitted') });
  const alerts = useAlerts({ feedback });
  const profile = useProfile({ feedback });
  const shiftChanges = useShiftChanges({ feedback, tz: me?.tz, onScheduleChanged: () => me && shifts.refresh(me.tz) });
  // The shift an alert just opened on Schedule or Shift Changes; forgotten once the worker leaves that screen.
  const [focus, setFocus] = useState<{ screen: Screen; shiftId: string } | null>(null);
  const focusShiftId = (screen: Screen) => (focus?.screen === screen ? focus.shiftId : null);

  /** After Supabase sign-in: check this is a worker account, then load their data. */
  const loadWorker = useCallback(async () => {
    const account = await fetchMe();
    setMe(account);
    profile.setAccount(account);
    await Promise.all([clock.refresh(), shifts.refresh(account.tz), clockHistory.refresh(), timeOff.refresh(account.tz), alerts.refresh(), profile.refresh(account), shiftChanges.refresh(account.tz)]);
    // Phone alerts already on here: make sure the server still has this phone (e.g. after a reinstall).
    void resyncPush();
    // The refresh functions are stable (useCallback), so this only needs to be made once.
  }, []);

  // On load: if this browser is still signed in, pick up where the worker left off.
  useEffect(() => {
    let isActive = true;
    getSupabase()
      .then(async (sb) => {
        if (isActive) setGoogleOn(isGoogleSignInOn());
        const { data } = await sb.auth.getSession();
        if (data.session && isActive) await loadWorker();
      })
      .catch(async (error) => {
        // Signed in, but not a worker here (e.g. the wrong Google account): sign out so they can try another.
        if (error instanceof AdminApiError && error.status === 403) await dropSignIn().catch(() => {});
        if (isActive) setLoginError(error instanceof Error ? error.message : 'Could not reach the scheduling server.');
      })
      .finally(() => {
        if (isActive) setIsSigningIn(false);
      });
    return () => {
      isActive = false;
    };
  }, [loadWorker]);

  useLiveSync(isAuthenticated, {
    refreshAlerts: alerts.refresh,
    refreshClock: clock.refresh,
    refreshOnReturn: () => me && Promise.all([shifts.refresh(me.tz), shiftChanges.refresh(me.tz), clockHistory.refresh()]),
  });

  // Opening the Alerts screen always fetches the latest, without waiting for the next poll.
  useEffect(() => {
    if (isAuthenticated && currentScreen === 'alerts') void alerts.refresh();
  }, [isAuthenticated, currentScreen, alerts.refresh]);

  // Opening the clock history fetches the latest too (e.g. a clock-out a minute ago).
  useEffect(() => {
    if (isAuthenticated && currentScreen === 'history') void clockHistory.refresh();
  }, [isAuthenticated, currentScreen, clockHistory.refresh]);

  // Same for open shifts and swap requests on the screens that show them.
  useEffect(() => {
    if (isAuthenticated && (currentScreen === 'shift-changes' || currentScreen === 'schedule')) void shiftChanges.refresh();
  }, [isAuthenticated, currentScreen, shiftChanges.refresh]);

  useEffect(() => {
    if (focus && currentScreen !== focus.screen) setFocus(null);
  }, [currentScreen, focus]);

  const handleSignIn = async (email: string, password: string) => {
    setLoginError('');
    feedback.clearAll();
    setIsSigningIn(true);
    try {
      await signIn(email, password);
      await loadWorker();
      navigateTo('dashboard');
    } catch (error) {
      // Signed in to Supabase but not a worker here (e.g. an admin): don't stay half signed in.
      await dropSignIn().catch(() => {});
      setMe(null);
      setLoginError(error instanceof Error ? error.message : 'Could not sign in.');
    } finally {
      setIsSigningIn(false);
    }
  };

  /** Go to Google. The page is left behind; it comes back through the check on load above. */
  const handleGoogleSignIn = async () => {
    setLoginError('');
    setIsSigningIn(true);
    try {
      await startGoogleSignIn();
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Could not open Google.');
      setIsSigningIn(false);
    }
  };

  // Pressing Back at Google can bring this page back exactly as it was left: make the buttons work again.
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setIsSigningIn(false);
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  /** Sign out and forget everything about this worker on this device (only dark mode stays). */
  const handleLogout = async () => {
    // Stop phone alerts first, while still signed in: this phone shouldn't get this worker's alerts.
    await turnOffForSignOut();
    await signOut().catch(() => {});
    setMe(null);
    clock.reset();
    shifts.reset();
    clockHistory.reset();
    shiftChanges.reset();
    timeOff.reset();
    alerts.reset();
    setFocus(null);
    profile.reset();
    feedback.clearAll();
    navigateTo('login');
  };

  /** The button on an alert: mark it read, clock in if it's a "Start Shift" alert, then go where it points. */
  const handleNotificationAction = async (notification: Notification) => {
    await alerts.markRead(notification);
    if (notification.action?.type === 'start' && !clock.clockState.isClockedIn) await clock.clockIn();
    openTarget(notification.action?.targetScreen ?? 'alerts', notification.action?.targetId);
  };

  /** Go to an alert's screen, straight to the time-off request or shift it's about. */
  const openTarget = (screen: Screen, targetId?: string) => {
    if (screen === 'time-off-detail') {
      timeOff.select(targetId ?? null);
      // Make sure the request is loaded (e.g. a decision that just arrived).
      void timeOff.refresh();
    }
    if (screen === 'clock-session') {
      clockHistory.select(targetId ?? null);
      // Load the fixed times (and a clock-in a manager just added).
      void clockHistory.refresh();
    }
    if (screen === 'schedule' || screen === 'shift-changes') {
      setFocus(targetId ? { screen, shiftId: targetId } : null);
      // The alert may be about a change the screen hasn't loaded yet.
      if (screen === 'schedule' && me) void shifts.refresh(me.tz);
    }
    navigateTo(screen);
  };

  /** Tapping the alert itself: mark it read and open its screen, if it has one. */
  const handleNotificationOpen = async (notification: Notification) => {
    await alerts.markRead(notification);
    if (notification.action?.targetScreen) openTarget(notification.action.targetScreen, notification.action.targetId);
  };

  const renderScreen = () => {
    if (!isAuthenticated || currentScreen === 'login') {
      return <LoginScreen banner={banner} error={loginError} isSigningIn={isSigningIn} onSignIn={handleSignIn} onGoogleSignIn={googleOn ? handleGoogleSignIn : undefined} />;
    }

    const shared = { banner, onNavigate: navigateTo, user: profile.user };
    switch (currentScreen) {
      case 'dashboard':
        return <DashboardScreen {...shared} clock={clock} nextShift={shifts.nextShift} tz={me.tz} />;
      case 'history':
        return <ClockHistoryScreen {...shared} history={clockHistory} tz={me.tz} weekStartsOn={me.weekStartsOn} />;
      case 'clock-session':
        return <ClockSessionScreen {...shared} history={clockHistory} tz={me.tz} />;
      case 'schedule':
        return <ScheduleScreen {...shared} focusShiftId={focusShiftId('schedule')} clock={clock} nextShift={shifts.nextShift} upcomingShifts={shifts.upcomingShifts} tz={me.tz} view={shifts.view} onViewChange={shifts.setView} shiftChanges={shiftChanges} />;
      case 'shift-changes':
        return <ShiftChangesScreen {...shared} focusShiftId={focusShiftId('shift-changes')} shiftChanges={shiftChanges} />;
      case 'time-off':
        return <TimeOffScreen {...shared} timeOff={timeOff} />;
      case 'time-off-detail':
        return <TimeOffDetailScreen {...shared} timeOff={timeOff} tz={me.tz} />;
      case 'new-request':
        return <NewRequestScreen {...shared} timeOff={timeOff} />;
      case 'request-submitted':
        return (
          <RequestSubmittedScreen
            {...shared}
            lastSubmitted={timeOff.lastSubmitted}
            onViewStatus={() => {
              timeOff.select(timeOff.lastSubmitted?.id ?? null);
              navigateTo(timeOff.lastSubmitted ? 'time-off-detail' : 'time-off');
            }}
          />
        );
      case 'alerts':
        return (
          <AlertsScreen
            {...shared}
            notifications={alerts.notifications}
            unreadCount={alerts.unreadCount}
            filter={alerts.filter}
            onFilterChange={alerts.setFilter}
            onToggleRead={alerts.toggleRead}
            onAction={handleNotificationAction}
            onOpen={handleNotificationOpen}
            onMarkAllRead={alerts.markAllRead}
          />
        );
      case 'profile':
        return (
          <ProfileScreen
            {...shared}
            editForm={profile.editForm}
            feedback={feedback}
            isEditingProfile={profile.isEditing}
            onEditFormChange={profile.setEditForm}
            onLogout={handleLogout}
            onSaveProfile={profile.save}
            onToggleDarkMode={profile.toggleDarkMode}
            onToggleNotifications={profile.toggleNotifications}
            setIsEditingProfile={profile.setIsEditing}
            settings={profile.settings}
          />
        );
      default:
        return <div>Screen not found</div>;
    }
  };

  return <AnimatePresence mode="wait">{renderScreen()}</AnimatePresence>;
}
