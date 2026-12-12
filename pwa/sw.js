const CACHE_NAME = 'chaptrack-pwa-v75';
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
  './shared/sb-auth.js',
  './shared/sb-readings-crud.js',
  './shared/sb-readings-sync.js',
  './shared/sb-engines.js',
  './shared/sb-notifs-prefs.js',
  './supabase-client.js',
  './shared/extras-core.js',
  './shared/extras-import.js',
  './shared/extras-meta-a.js',
  './shared/extras-meta-b.js',
  './shared/extras-meta-c.js',
  './shared/extras-backups.js',
  './shared/extras-dup.js',
  './shared/extras-summary.js',
  './reading-extras.js',
  './shared/sec-pin-queue.js',
  './security-sync.js',
  './cloud/pack.js',
  './cloud/merge.js',
  './cloud/sync.js',
  './cloud/oauth.js',
  './cloud/google.js',
  './cloud/onedrive.js',
  './cloud/dropbox.js',
  './cloud/webdav.js',
  './cloud/defaults.js',
  './cloud/supabase-config.json',
  './cloud/index.js',
  './app/state.js',
  './app/helpers.js',
  './app/cover-cache.js',
  './app/cloud-sync.js',
  './app/supabase-sync.js',
  './app/form-fields.js',
  './app/form-modal.js',
  './app/cover-recovery.js',
  './app/settings-ui.js',
  './app/settings-cloud.js',
  './app/cloud-login.js',
  './app/stats.js',
  './app/modals-history-schedule.js',
  './app/notifications-popover.js',
  './app/notifications.js',
  './app/list-filters.js',
  './app/list-card-cover.js',
  './app/list-card-body.js',
  './app/list-card-actions.js',
  './app/list.js',
  './app/list-bulk.js',
  './app/export-import.js',
  './app/tab-search.js',
  './app/rules-history.js',
  './app/settings-rules.js',
  './app/security-ui.js',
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
    url.hostname.endsWith('.wsrv.nl') ||
    url.hostname === 'images.weserv.nl';

  if (url.origin !== self.location.origin) {
    if (!isImageRequest) return;
    const bypassCache = url.searchParams.has('_r') || url.searchParams.get('refresh') === '1';
    event.respondWith(
      (async () => {
        const cache = await caches.open(IMAGE_CACHE_NAME);
        if (!bypassCache) {
          const cached = await cache.match(event.request);
          if (cached && (cached.ok || cached.type === 'opaque')) return cached;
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
          if (fallback && (fallback.ok || fallback.type === 'opaque')) return fallback;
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
