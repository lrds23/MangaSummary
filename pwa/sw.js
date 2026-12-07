const CACHE_NAME = 'chaptrack-pwa-v69';
const IMAGE_CACHE_NAME = 'chaptrack-pwa-images-v1';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './logger.js',
  './theme-config.js',
  './site-rules.js',
  './search-engines.js',
  './config.js',
  './supabase-client.js',
  './reading-extras.js',
  './security-sync.js',
  '../cloud/pack.js',
  '../cloud/merge.js',
  '../cloud/sync.js',
  '../cloud/oauth.js',
  '../cloud/google.js',
  '../cloud/onedrive.js',
  '../cloud/dropbox.js',
  '../cloud/webdav.js',
  '../cloud/defaults.js',
  '../cloud/supabase-config.json',
  '../cloud/index.js',
  './app.js',
  './manifest.webmanifest',
  './icons/icon48.png',
  './icons/icon128.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(ASSETS).catch(() =>
        Promise.allSettled(ASSETS.map((url) => cache.add(url)))
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== IMAGE_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  const isImageRequest =
    event.request.destination === 'image' ||
    /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url.pathname + url.search) ||
    url.hostname === 'wsrv.nl' ||
    url.hostname.endsWith('.wsrv.nl');

  if (url.origin !== self.location.origin) {
    if (!isImageRequest) return;
    const bypassCache = url.searchParams.has('_r') || url.searchParams.get('refresh') === '1';
    event.respondWith(
      (async () => {
        const cache = await caches.open(IMAGE_CACHE_NAME);
        if (!bypassCache) {
          const cached = await cache.match(event.request);
          if (cached) return cached;
        }
        try {
          const res = await fetch(event.request);
          if (res && (res.ok || res.type === 'opaque')) {
            cache.put(event.request, res.clone());
            if (bypassCache) {
              const cleanUrl = new URL(event.request.url);
              cleanUrl.searchParams.delete('_r');
              cleanUrl.searchParams.delete('refresh');
              cache.put(cleanUrl.toString(), res.clone());
            }
          }
          return res;
        } catch (err) {
          const fallback = await cache.match(event.request);
          if (fallback) return fallback;
          throw err;
        }
      })()
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
