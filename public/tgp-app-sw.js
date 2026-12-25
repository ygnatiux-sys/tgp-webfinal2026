/**
 * public/tgp-app-sw.js
 * Service Worker de la PWA privada TGP Buzón (/tgp-app/).
 * - Intercepta localmente el POST de Web Share Target (/tgp-app/buzon-ingesta) ANTES de salir a red.
 * - Guarda texto, URL y hasta 10 archivos/imágenes en IndexedDB local y redirige 303 a
 *   /tgp-app/buzon-ingesta?shared=1 (evitando pérdida de datos si Cloudflare Zero Trust pide re-login).
 * - Incluye listener fetch válido pass-through con credenciales para cumplir instalabilidad PWA en Android.
 */

const DB_NAME = 'tgp-buzon-share-db';
const STORE_NAME = 'pending-shares';
const SHARE_KEY = 'latest';

function openShareDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveSharedPayload(payload) {
  const db = await openShareDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(payload, SHARE_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  const cleanPath = url.pathname.replace(/\/+$/, '');

  // Interceptar envío nativo de Android Web Share Target localmente (cero pérdida ante Zero Trust 302)
  if (req.method === 'POST' && cleanPath === '/tgp-app/buzon-ingesta') {
    event.respondWith(
      (async () => {
        try {
          const formData = await req.formData();
          const title = String(formData.get('title') || '').trim();
          const text = String(formData.get('text') || '').trim();
          const sharedUrl = String(formData.get('url') || '').trim();
          const rawFiles = formData.getAll('media');

          const serializedFiles = [];
          for (let i = 0; i < Math.min(rawFiles.length, 12); i++) {
            const f = rawFiles[i];
            if (f && typeof f.arrayBuffer === 'function' && f.size > 0) {
              const buffer = await f.arrayBuffer();
              serializedFiles.push({
                name: f.name || `compartido-${i + 1}`,
                type: f.type || 'application/octet-stream',
                size: f.size,
                buffer
              });
            }
          }

          await saveSharedPayload({
            title,
            text,
            url: sharedUrl,
            files: serializedFiles,
            createdAt: Date.now()
          });
        } catch (err) {
          console.error('[tgp-app-sw] Error guardando share_target:', err);
        }

        return Response.redirect('/tgp-app/buzon-ingesta?shared=1', 303);
      })()
    );
    return;
  }

  // Listener fetch pass-through para navegaciones y recursos bajo /tgp-app/
  if (req.method === 'GET' && url.origin === self.location.origin && url.pathname.startsWith('/tgp-app/')) {
    event.respondWith(fetch(req));
  }
});
