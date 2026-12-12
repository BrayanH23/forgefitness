const VERSION = '1.7.0';

const CACHE_PREFIX = 'forge-app-';

const CACHE_NAME = CACHE_PREFIX + VERSION;

const ROOT = self.registration.scope;

const APP_FILES = [
  './',
  './index.html',
  './manifest.json',

  './src/main.js',
  './src/style.css',
  './src/program.js',
  './src/trainingWeek.js',
  './src/db.js',
  './src/workout.js',
  './src/restTimer.js',
  './src/backup.js',
  './src/progression.js',
  './src/performance.js',
  './src/progressSpotlight.js',
  './src/recovery.js',
  './src/cardio.js',
  './src/physique.js',
  './src/coach.js',
  './src/weeklyReview.js',

  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

const APP_URLS = APP_FILES.map(
  path => new URL(path, ROOT).href
);

// INSTALL
// Save all required application files.

self.addEventListener('install', event => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(
        CACHE_NAME
      );

      await cache.addAll(
        APP_URLS.map(url =>
          new Request(url, {
            cache: 'reload',
          })
        )
      );

      console.log(
        'STRYVEX offline files installed:',
        VERSION
      );
    })()
  );
});

// ACTIVATE
// Remove outdated STRYVEX application caches.

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(key =>
            key.startsWith(CACHE_PREFIX) &&
            key !== CACHE_NAME
          )
          .map(key => caches.delete(key))
      );

      await self.clients.claim();

      console.log(
        'STRYVEX service worker active:',
        VERSION
      );
    })()
  );
});

// FETCH
// Serve the installed application files
// from the current version's cache.

self.addEventListener('fetch', event => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) {
    return;
  }

  if (!url.href.startsWith(ROOT)) {
    return;
  }

  // Application navigation.

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(
          CACHE_NAME
        );

        const page = await cache.match(
          new URL('./index.html', ROOT).href
        );

        return page || fetch(request);
      })()
    );

    return;
  }

  // Normalize query strings on known files.

  const cleanUrl = new URL(request.url);

  cleanUrl.search = '';
  cleanUrl.hash = '';

  if (!APP_URLS.includes(cleanUrl.href)) {
    return;
  }

  // Application assets.

  event.respondWith(
    (async () => {
      const cache = await caches.open(
        CACHE_NAME
      );

      const cached = await cache.match(
        cleanUrl.href
      );

      if (cached) {
        return cached;
      }

      return fetch(request);
    })()
  );
});
