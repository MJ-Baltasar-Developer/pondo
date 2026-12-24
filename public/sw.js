// Online, people always get the newest Pondo. The saved copy is for when there is no network.
// Raise the number when this file changes in a way that old saved copies must not survive.
const CACHE_NAME = 'pondo-v4';
const PAGE = '/'; // every address shows the same page
const EXTRAS = ['/manifest.webmanifest', '/pondo-logo.png', '/pondo-icon-192.png'];
const SLOW_MS = 4000;

const isPage = (res) => (res.headers.get('content-type') || '').includes('text/html');

/** Saves a page only after the code it needs, so that a saved page always opens. */
async function savePage(res) {
  const cache = await caches.open(CACHE_NAME);
  const html = await res.clone().text();
  const files = [...new Set(html.match(/\/assets\/[^"'\s>]+/g) || [])];
  await Promise.all(files.map((file) => getAsset(file)));
  await cache.put(PAGE, res);
}

/** Files in /assets/ have a new name whenever they change, so a saved one is never out of date. */
async function getAsset(request) {
  const cache = await caches.open(CACHE_NAME);
  const saved = await cache.match(request, { ignoreVary: true });
  if (saved) return saved;
  const res = await fetch(request);
  // The host answers a missing file with the page itself, which must not be saved as code.
  if (!res.ok || isPage(res)) throw new Error('Missing file');
  await cache.put(request, res.clone());
  return res;
}

/** The network's answer, or the saved copy when the network fails or is slow. */
async function newestFirst(event, key, save) {
  // Asks for the key, not the address in the request: Cloudflare answers "not found" for /app here.
  const saved = async () => (await caches.open(CACHE_NAME)).match(key);
  // no-cache: ask the server whether the browser's own copy is still current.
  const online = fetch(key, { cache: 'no-cache' });
  event.waitUntil(online.then((res) => (res.ok ? save(res.clone()) : undefined)).catch(() => {}));

  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(() => resolve(saved()), SLOW_MS);
  });
  try {
    const res = (await Promise.race([online, slow])) || (await online);
    return res.ok ? res : (await saved()) || res;
  } catch (error) {
    const copy = await saved();
    if (copy) return copy;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const page = await fetch(PAGE, { cache: 'no-cache' });
      if (!page.ok) throw new Error('Pondo could not be saved for offline use');
      await Promise.all([savePage(page), cache.addAll(EXTRAS)]);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  const isFile = /\.\w+$/.test(url.pathname);
  if (request.mode === 'navigate' && !isFile) {
    event.respondWith(newestFirst(event, PAGE, (res) => (isPage(res) ? savePage(res) : undefined)));
  } else if (url.pathname.startsWith('/assets/')) {
    event.respondWith(getAsset(request).catch(() => fetch(request)));
  } else if (EXTRAS.includes(url.pathname) && request.mode !== 'navigate') {
    event.respondWith(
      newestFirst(event, url.pathname, async (res) => (await caches.open(CACHE_NAME)).put(url.pathname, res))
    );
  }
});
