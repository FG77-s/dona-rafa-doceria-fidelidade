/* Service Worker — Dona Rafa Doceria PWA.
 *
 * Estratégia:
 *  - `precache`  : shell + ícones (imutáveis). Cache-first.
 *  - navegação   : network-first; se a rede cair, serve o shell em cache (offline).
 *  - assets do build (hasheados pelo Vite) : cacheados sob demanda no primeiro fetch,
 *    cache-first em visitas seguintes (stale-while-revalidate implícito via rede primeiro).
 *
 * O app exige rede para operações reais (login, registrar compra, selo) via Supabase,
 * mas o SW garante que a interface abre e renderiza mesmo sem conexão, e torna o
 * boot rápido em visitas repetidas.
 */

const CACHE = 'dona-rafa-v1';

// Shell imutável e independente do hash do build.
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/maskable-192.png',
  '/icons/maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/icons/favicon-64.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .finally(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Só GETs same-origin. Supabase API / edge functions ficam noutro domínio passam direto.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) {
    return;
  }
  const url = new URL(req.url);

  // Navegação: network-first, cai para o shell cacheado quando offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          // atualiza o HTML base no cache para a próxima offline
          caches.open(CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('/').then((r) => r || caches.match('/index.html'))),
    );
    return;
  }

  // Assets (JS/CSS/fontes/img) e ícones: cache-first com atualização em segundo plano.
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          // só cacheia respostas válidas
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      // cache-first: se temos em cache, responde daqui e atualiza em background.
      return cached || network;
    }),
  );
});