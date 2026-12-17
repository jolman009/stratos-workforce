/**
 * Phone alerts for this device (Web Push).
 *
 * After the worker allows alerts, the browser makes a "subscription" (an address at its push
 * service plus two keys). We send it to the scheduling server, which then alerts this phone
 * about new shifts, approved time off and swaps. The service worker (public/sw.js) shows them.
 */
import { AdminApiError, deletePushSubscription, fetchPushKey, savePushSubscription, sendPushTest, type PushSubscriptionJson } from '../api/admin';

export type PushState =
  | 'unsupported' // this browser can't do push alerts
  | 'ios-home-screen' // iPhone/iPad: only after "Add to Home Screen"
  | 'not-configured' // the server has no push keys yet
  | 'blocked' // the worker (or browser) said no; only browser settings can change it
  | 'off'
  | 'on';

function isIos() {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac with a touch screen.
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

/** The service worker, if one is (or soon will be) running. Local development has none. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  // Production registers it on load; wait briefly in case that hasn't happened yet.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 3000))]);
}

/** The server's public key, as the bytes PushManager wants. */
function keyBytes(base64url: string) {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const sameKey = (a: ArrayBuffer, b: Uint8Array) => {
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
};

const save = (sub: PushSubscription) => savePushSubscription(sub.toJSON() as PushSubscriptionJson);

/** What this phone's alerts look like right now. */
export async function pushState(): Promise<PushState> {
  if (!pushSupported()) return isIos() && !isStandalone() ? 'ios-home-screen' : 'unsupported';
  const { publicKey } = await fetchPushKey();
  if (!publicKey) return 'not-configured';
  if (Notification.permission === 'denied') return 'blocked';
  const reg = await registration();
  if (!reg) return 'unsupported';
  const sub = await reg.pushManager.getSubscription();
  return sub && Notification.permission === 'granted' ? 'on' : 'off';
}

/** Ask for permission (must follow a tap) and turn alerts on for this phone. */
export async function turnOn(): Promise<PushState> {
  const { publicKey } = await fetchPushKey();
  if (!publicKey) return 'not-configured';
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off'; // closed the prompt without choosing
  const reg = await registration();
  if (!reg) return 'unsupported';
  const key = keyBytes(publicKey);
  let sub = await reg.pushManager.getSubscription();
  // A subscription made with a different server key can't receive our alerts: replace it.
  const current = sub?.options.applicationServerKey;
  if (sub && current && !sameKey(current, key)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch (e) {
      // e.g. a browser with push turned off (Brave's default) or no connection to its push service.
      throw new Error(
        `This browser couldn’t turn alerts on. Check that notifications aren’t switched off in its settings, then try again. (${(e as Error).message})`,
      );
    }
  }
  await save(sub);
  return 'on';
}

/** Stop alerts on this phone: tell the server, then drop the browser's subscription. */
export async function turnOff(): Promise<void> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await deletePushSubscription(sub.endpoint).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** Signing out: this phone should stop getting this worker's alerts. Never waits long. */
export async function turnOffForSignOut(): Promise<void> {
  if (!pushSupported()) return;
  await Promise.race([turnOff().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
}

/** Signed in with alerts already on: re-send the subscription so the server has it (cheap, safe to repeat). */
export async function resyncPush(): Promise<void> {
  if (!pushSupported() || Notification.permission !== 'granted') return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await save(sub).catch(() => {});
}

/**
 * 'expired': the server has no working registration for this phone (its push service rejected it, or
 * it was removed). The browser's copy is useless then, so it's dropped: "Turn on" makes a fresh one.
 */
export async function sendTestAlert(): Promise<'sent' | 'expired'> {
  try {
    await sendPushTest();
    return 'sent';
  } catch (e) {
    if (e instanceof AdminApiError && e.status === 409) {
      await turnOff();
      return 'expired';
    }
    throw e;
  }
}
