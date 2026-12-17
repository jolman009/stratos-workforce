import { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import type { Feedback } from '../../lib/feedback';
import { pushState, sendTestAlert, turnOff, turnOn, type PushState } from '../../lib/push';

const EXPLAIN: Record<Exclude<PushState, 'on' | 'off'>, string> = {
  unsupported: 'This browser can’t show phone alerts. Try Chrome on Android, or Safari on an iPhone.',
  'ios-home-screen': 'On iPhone, first tap Share, then Add to Home Screen. Open My Shifts from your Home Screen and turn alerts on there.',
  'not-configured': 'Phone alerts aren’t set up on the scheduling server yet. Ask your manager.',
  blocked: 'Alerts are blocked for this site. Allow notifications for it in your browser or phone settings, then come back.',
};

/**
 * Phone alerts for this device: the Notifications switch above decides whether the worker gets
 * alerts at all; this decides whether this phone pops them up. Each phone is turned on separately.
 */
export function PhoneAlerts({
  accountAlertsOn,
  feedback,
}: {
  accountAlertsOn: boolean;
  feedback: Pick<Feedback, 'showError' | 'showNotice' | 'clearError'>;
}) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    pushState()
      .then((s) => active && setState(s))
      .catch(() => active && setState('off'));
    return () => {
      active = false;
    };
  }, []);

  const run = async (work: () => Promise<void>, failure: string) => {
    feedback.clearError();
    setBusy(true);
    try {
      await work();
    } catch (error) {
      feedback.showError(failure, error);
    } finally {
      setBusy(false);
    }
  };

  const enable = () =>
    run(async () => {
      const next = await turnOn();
      setState(next);
      if (next === 'on') feedback.showNotice('Phone alerts are on. Try “Send a test alert” to check.');
    }, 'Could not turn phone alerts on.');

  const disable = () =>
    run(async () => {
      await turnOff();
      setState('off');
      feedback.showNotice('Phone alerts are off on this phone.');
    }, 'Could not turn phone alerts off.');

  const test = () =>
    run(async () => {
      if ((await sendTestAlert()) === 'expired') {
        setState('off');
        feedback.showNotice('Alerts had stopped working on this phone. Tap “Turn on phone alerts” to set them up again.');
        return;
      }
      feedback.showNotice('Test alert sent. It should pop up in a few seconds.');
    }, 'Could not send a test alert.');

  const status = state === null ? 'Checking…' : state === 'on' ? 'On for this phone' : state === 'off' ? 'Off for this phone' : 'Not available here';

  return (
    <div className="p-5 space-y-3">
      <div className="flex items-center gap-4">
        <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center shadow-sm shrink-0">
          <Smartphone className="text-primary" size={20} />
        </div>
        <div className="min-w-0">
          <p className="font-bold text-on-surface">Phone alerts</p>
          <p className="text-xs text-on-surface-variant" aria-live="polite">
            {status}
          </p>
        </div>
      </div>
      {state && state !== 'on' && state !== 'off' && <p className="text-sm text-on-surface-variant">{EXPLAIN[state]}</p>}
      {state === 'off' && <p className="text-sm text-on-surface-variant">Get a pop-up on this phone when you’re scheduled, or a request or swap is answered.</p>}
      {state === 'on' && !accountAlertsOn && (
        <p role="note" className="rounded-lg bg-primary/5 border border-primary/15 px-3 py-2 text-sm text-on-surface">
          Notifications is switched off above, so no alerts will be sent until you switch it back on.
        </p>
      )}
      {(state === 'off' || state === 'on') && (
        <div className="flex flex-wrap gap-2">
          {state === 'off' ? (
            <button type="button" onClick={enable} disabled={busy} className="bg-primary text-white px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-60">
              Turn on phone alerts
            </button>
          ) : (
            <>
              <button type="button" onClick={test} disabled={busy} className="bg-primary text-white px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-60">
                Send a test alert
              </button>
              <button type="button" onClick={disable} disabled={busy} className="border border-outline-variant text-primary px-4 py-2 rounded-lg text-sm font-bold disabled:opacity-60">
                Turn off
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
