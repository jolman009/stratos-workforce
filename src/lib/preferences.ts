import { STORAGE_KEY } from '../appState';

/**
 * The only thing this app keeps on the device: the dark-mode switch.
 * Everything else (shifts, clock, time off, alerts, profile) comes from the admin dashboard.
 */
const PREFS_KEY = 'stratos-workforce-prefs-v1';

interface DevicePreferences {
  darkMode: boolean;
}

export function loadPreferences(): DevicePreferences {
  if (typeof window === 'undefined') return { darkMode: false };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (raw) return { darkMode: Boolean((JSON.parse(raw) as Partial<DevicePreferences>).darkMode) };

    // Older versions saved the whole app state (including the worker's details) on the device.
    // Keep their dark-mode choice, then delete the rest so nothing personal stays behind.
    const legacy = window.localStorage.getItem(STORAGE_KEY);
    if (legacy) {
      const darkMode = Boolean((JSON.parse(legacy) as { settings?: { darkMode?: boolean } }).settings?.darkMode);
      window.localStorage.removeItem(STORAGE_KEY);
      savePreferences({ darkMode });
      return { darkMode };
    }
  } catch {
    // Unreadable storage: fall back to the default.
  }
  return { darkMode: false };
}

export function savePreferences(prefs: DevicePreferences) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Private browsing or full storage: the choice just won't survive a reload.
  }
}
