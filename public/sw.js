// My Shifts (Schedule Me Now · Team) service worker.
//
// What it does:
//  - Keeps a copy of the app's own files (scripts, styles, icons) so repeat visits load fast.
//  - Shows /offline.html when the app can't load because there is no connection.
//  - Shows phone alerts (new shifts, time off, swaps) and opens the Alerts screen when tapped.
//
// What it never does:
//  - Touch requests to another site. Shifts, clock punches and alerts come from the scheduling
//    server (another address) and sign-in goes to Supabase, so they are never stored here.
//
// Bump VERSION to throw away every old cache on the next visit.
const VERSION = 'v1';
const SHELL_CACHE = `mys-shell-${VERSION}`;
const ASSET_CACHE = `mys-assets-${VERSION}`;
const MAX_ASSETS = 60;

const SHELL_FILES = ['/offline.html', '/brand/mark.png', '/favicon-32.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('mys-') && key !== SHELL_CACHE && key !== ASSET_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Keep the asset cache from growing forever across deploys: drop the oldest entries.
async function trimAssets() {
  const cache = await caches.open(ASSET_CACHE);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ASSETS; i++) await cache.delete(keys[i]);
}

// Built files under /assets/ have a content hash in their name, so a stored copy never goes stale.
async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(ASSET_CACHE);
    await cache.put(request, response.clone());
    trimAssets();
  }
  return response;
}

// Icons and images: answer from the stored copy right away, refresh it in the background.
async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await caches.match(request); // either cache: the logo is stored with the offline page
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached || Response.error());
  return cached || network;
}

// Pages always come from the network so you see the latest version; the offline page is the fallback.
async function networkFirstPage(request) {
  try {
    return await fetch(request);
  } catch {
    const offline = await caches.match('/offline.html');
    return offline || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstPage(request));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
  } else if (url.pathname.startsWith('/brand/') || /^\/(favicon|apple-touch-icon)/.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});

// ---------- phone alerts ----------

// The server links worker alerts as "/?screen=alerts". This app picks its screen from the
// address's #part, so turn that into "/#alerts". Anything else opens the app's start screen.
function appUrl(raw) {
  try {
    const url = new URL(typeof raw === 'string' && raw.startsWith('/') ? raw : '/', self.location.origin);
    const screen = url.searchParams.get('screen');
    return new URL(screen && /^[a-z-]+$/.test(screen) ? `/#${screen}` : '/', self.location.origin).href;
  } catch {
    return new URL('/', self.location.origin).href;
  }
}

// The server encrypts each alert for this phone; the browser decrypts it before this runs.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'My Shifts';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/brand/icon-192.png',
      badge: '/favicon-32.png',
      tag: data.tag,
      data: { url: appUrl(data.url) },
    }),
  );
});

// Tapping an alert: reuse an open window of the app if there is one, otherwise open a new one.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || new URL('/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const mine = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (mine) {
        await mine.focus();
        if ('navigate' in mine) return mine.navigate(url);
        return;
      }
      return self.clients.openWindow(url);
    })(),
  );
});
