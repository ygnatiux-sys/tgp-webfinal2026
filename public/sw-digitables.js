// public/sw-digitables.js
// Service Worker aislado para /digitables/playroom/ (soporte 100% offline)
const CACHE_VERSION = 'digitables-playroom-v1';

const CORE_ASSETS = [
  '/digitables/playroom/',
  '/digitables/playroom-en/',
  '/digitables.webmanifest',
  '/icons/digitables-192.png',
  '/icons/digitables-512.png',
  '/icons/digitables-apple-touch-180.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      await Promise.allSettled(
        CORE_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
        )
      );
      await self.skipWaiting();
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.startsWith('digitables-playroom-') && k !== CACHE_VERSION)
          .map((k) => caches.delete(k))
      );
      await self.clients.claim();
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((c) => c.postMessage({ type: 'DIGITABLES_OFFLINE_READY' }));
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1. Assets estáticos versionados de Astro, fuentes e íconos -> Cache-First
  if (
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/_astro/') ||
      url.pathname.startsWith('/fonts/') ||
      url.pathname.startsWith('/icons/') ||
      url.pathname === '/digitables.webmanifest')
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 2. Fotos reales en R2 -> Cache-First tolerante a fallos sin romper offline
  if (url.hostname === 'storage.thegreatpuzzleproject.com') {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req, { mode: 'no-cors' })
          .then((res) => {
            if (res) {
              const copy = res.clone();
              caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
            }
            return res;
          })
          .catch(() => cached || Response.error());
      })
    );
    return;
  }

  // 3. Navegación dentro de /digitables/playroom/ -> Network-First con fallback a caché
  if (
    url.origin === self.location.origin &&
    url.pathname.startsWith('/digitables/playroom')
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((c) => c || caches.match('/digitables/playroom/')))
    );
  }
});
