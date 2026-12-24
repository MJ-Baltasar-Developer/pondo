import { inPhoneApp } from './saveFile';

/** The website works offline through public/sw.js. The Android app already holds its files, so it needs no cache. */
export async function setUpOfflineCache(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  if (!inPhoneApp()) {
    await navigator.serviceWorker.register('/sw.js');
    return;
  }
  // Earlier versions of the app did set one up, and it could show old files after an update.
  for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
  for (const key of await caches.keys()) if (key.startsWith('pondo-')) await caches.delete(key);
}
