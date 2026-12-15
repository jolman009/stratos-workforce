import { useCallback, useEffect, useState } from 'react';
import { Screen } from '../types';

const SCREENS: Screen[] = ['login', 'dashboard', 'history', 'clock-session', 'schedule', 'shift-changes', 'time-off', 'time-off-detail', 'new-request', 'alerts', 'profile', 'request-submitted'];

function isScreen(value: string): value is Screen {
  return (SCREENS as string[]).includes(value);
}

function getScreenFromHash(): Screen {
  if (typeof window === 'undefined') return 'login';
  const screen = window.location.hash.replace('#', '');
  return isScreen(screen) ? screen : 'login';
}

/**
 * Which screen is showing. It lives in the address bar (#schedule, #time-off, ...) so the
 * browser's back button works. Signed-out workers always see the login screen.
 */
export function useScreen(isAuthenticated: boolean) {
  const [currentScreen, setCurrentScreen] = useState<Screen>(() => getScreenFromHash());

  const navigateTo = useCallback((screen: Screen) => {
    setCurrentScreen(screen);
    if (typeof window !== 'undefined') window.location.hash = screen;
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const nextScreen = getScreenFromHash();
      setCurrentScreen(isAuthenticated ? (nextScreen === 'login' ? 'dashboard' : nextScreen) : 'login');
    };
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [isAuthenticated]);

  return { currentScreen, navigateTo };
}
