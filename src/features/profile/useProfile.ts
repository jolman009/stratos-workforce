import { useCallback, useEffect, useState } from 'react';
import { fetchProfile, toUser, updateProfile, type Me } from '../../api/admin';
import type { Feedback } from '../../lib/feedback';
import { loadPreferences, savePreferences } from '../../lib/preferences';
import { AppSettings, User } from '../../types';

const SIGNED_OUT_USER: User = { id: '', name: '', email: '', phone: '', photoUrl: '' };

/**
 * The worker's profile and settings. The phone number and the Notifications switch are saved
 * with the worker in the admin dashboard (so they follow them to another phone); the name and
 * email are managed by the admin. Only dark mode is kept on this device.
 */
export function useProfile({ feedback }: { feedback: Pick<Feedback, 'showError' | 'showNotice' | 'clearError'> }) {
  const { showError, showNotice, clearError } = feedback;
  const [user, setUser] = useState<User>(SIGNED_OUT_USER);
  const [settings, setSettings] = useState<AppSettings>(() => ({ notificationsEnabled: true, darkMode: loadPreferences().darkMode }));
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', phone: '' });

  useEffect(() => {
    document.body.classList.toggle('theme-night', settings.darkMode);
  }, [settings.darkMode]);

  useEffect(() => {
    setEditForm({ name: user.name, phone: user.phone });
  }, [user]);

  /** Show the account right after sign-in, before the profile itself has loaded. */
  const setAccount = useCallback((account: Me) => setUser(toUser(account)), []);

  const refresh = useCallback(
    async (account: Me) => {
      try {
        const profile = await fetchProfile();
        setUser(toUser({ ...account, name: profile.name }, profile.phone));
        setSettings((prev) => ({ ...prev, notificationsEnabled: profile.alertsEnabled }));
      } catch (error) {
        showError('Could not load your profile.', error);
      }
    },
    [showError],
  );

  /** Only the phone number is editable here: the name and email are managed by the admin. */
  const save = async () => {
    clearError();
    try {
      const profile = await updateProfile({ phone: editForm.phone.trim() });
      setUser((prev) => ({ ...prev, phone: profile.phone }));
      setIsEditing(false);
      showNotice('Profile saved.');
    } catch (error) {
      showError('Could not save profile changes.', error);
    }
  };

  const toggleNotifications = async () => {
    const nextValue = !settings.notificationsEnabled;
    setSettings((prev) => ({ ...prev, notificationsEnabled: nextValue }));
    clearError();
    try {
      const profile = await updateProfile({ alertsEnabled: nextValue });
      setSettings((prev) => ({ ...prev, notificationsEnabled: profile.alertsEnabled }));
    } catch (error) {
      setSettings((prev) => ({ ...prev, notificationsEnabled: !nextValue }));
      showError('Could not update notification preferences.', error);
    }
  };

  /** The theme is a preference for this device only. */
  const toggleDarkMode = () => {
    setSettings((prev) => {
      const next = { ...prev, darkMode: !prev.darkMode };
      savePreferences({ darkMode: next.darkMode });
      return next;
    });
  };

  const reset = () => {
    setUser(SIGNED_OUT_USER);
    setIsEditing(false);
  };

  return { user, settings, isEditing, setIsEditing, editForm, setEditForm, setAccount, refresh, save, toggleNotifications, toggleDarkMode, reset };
}
