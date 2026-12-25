// Minimal service worker: makes the app installable and lets already-visited
// pages open with no network, or with a connection that never answers.
// Deliberately not a full offline-first cache — Firebase reads/writes still need
// a real connection; the offline sale queue (src/lib/offline/sale-queue.ts)
// covers the POS itself while offline.
const VERSION = 'v3';
const PAGE_CACHE = `store-console-shell-${VERSION}`;
// Build files have a hash in their name, so a cached copy is never out of date.
const STATIC_CACHE = `store-console-shell-static-${VERSION}`;
const SHELL_ASSETS = ['/', '/manifest.json', '/icon.svg'];

// Wi-Fi without internet doesn't fail, it just never answers. After this long a
// saved copy is used instead, if there is one.
const NETWORK_TIMEOUT_MS = 4000;
// Every deploy adds new build files; drop the oldest ones.
const MAX_STATIC_FILES = 200;
const MAX_PAGES = 100;

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(PAGE_CACHE).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    const current = [PAGE_CACHE, STATIC_CACHE];
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(keys.filter((k) => !current.includes(k)).map((k) => caches.delete(k))))
    );
    self.clients.claim();
});

// Only complete, successful, same-origin responses — never error pages,
// redirects or partial (range) responses.
function isCacheable(response) {
    return response.status === 200 && response.type === 'basic';
}

/** Saves in the background. The event can already be over when a slow response
 * finally arrives; saving is then best effort. */
function saveLater(event, cacheName, response, limit) {
    const saving = save(cacheName, event.request, response, limit).catch(() => {
    });
    try {
        event.waitUntil(saving);
    } catch {
        // Event already finished.
    }
}

async function save(cacheName, request, response, limit) {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
    const keys = await cache.keys(); // oldest first
    await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((key) => cache.delete(key)));
}

async function cacheFirst(event) {
    const cached = await caches.match(event.request);
    if (cached) return cached;
    const response = await fetch(event.request);
    if (isCacheable(response)) {
        saveLater(event, STATIC_CACHE, response.clone(), MAX_STATIC_FILES);
    }
    return response;
}

async function networkFirst(event) {
    const {request} = event;
    const network = fetch(request).then((response) => {
        if (isCacheable(response)) {
            saveLater(event, PAGE_CACHE, response.clone(), MAX_PAGES);
        }
        return response;
    });

    try {
        const winner = await Promise.race([
            network,
            new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS)),
        ]);
        if (winner) return winner;
        // Too slow. Without a saved copy there is nothing better than waiting.
        const cached = await caches.match(request);
        if (!cached) return await network;
        network.catch(() => {
        });
        return cached;
    } catch {
        const cached = await caches.match(request);
        if (cached) return cached;
        // Fall back to the saved shell only for page navigations, not for
        // scripts, styles or images.
        const shell = request.mode === 'navigate' && (await caches.match('/'));
        return shell || Response.error();
    }
}

self.addEventListener('fetch', (event) => {
    const {request} = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    // Only this app's own files. Everything else — Firebase (including regional
    // *.firebasedatabase.app hosts and their long-polling requests), Google APIs,
    // anything third-party — goes straight to the network, never through here.
    if (url.origin !== self.location.origin) return;
    // Next.js dev/HMR requests change constantly; don't cache them.
    if (url.pathname.startsWith('/_next/webpack-hmr') || url.pathname.startsWith('/__nextjs')) return;

    event.respondWith(url.pathname.startsWith('/_next/static/') ? cacheFirst(event) : networkFirst(event));
});
