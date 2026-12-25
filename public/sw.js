// Minimal service worker: makes the app shell installable and lets already-
// visited pages open with no network. Deliberately not a full offline-first
// cache — Firebase reads/writes still need a real connection; the offline
// sale queue (see src/lib/offline/sale-queue.ts) is what covers the POS
// itself while offline.
const CACHE_NAME = 'store-console-shell-v2';
const SHELL_ASSETS = ['/', '/manifest.json', '/icon.svg'];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    // Only this app's own files. Everything else — Firebase (including
    // regional *.firebasedatabase.app hosts and their long-polling requests),
    // Google APIs, anything third-party — goes straight to the network,
    // never through this cache.
    if (url.origin !== self.location.origin) return;
    // Next.js dev/HMR and data requests change constantly; don't cache them.
    if (url.pathname.startsWith('/_next/webpack-hmr') || url.pathname.startsWith('/__nextjs')) return;

    event.respondWith(
        fetch(request)
            .then((response) => {
                // Cache only complete, successful, same-origin responses — never
                // error pages, redirects or partial (range) responses.
                if (response.ok && response.status === 200 && response.type === 'basic') {
                    const copy = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {
                    });
                }
                return response;
            })
            .catch(() =>
                caches.match(request).then((cached) => {
                    if (cached) return cached;
                    // Fall back to the cached shell only for page navigations,
                    // not for scripts/styles/images.
                    if (request.mode === 'navigate') return caches.match('/');
                    return Response.error();
                })
            )
    );
});
