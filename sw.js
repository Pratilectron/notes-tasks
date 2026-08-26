const CACHE_NAME = 'notes-tasks-os-v7';

// All critical files required for complete offline operation
const INITIAL_ASSETS = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './manifest.json',
    './icon.svg',
    './icon-maskable.svg',
    './assets/vendor/quill.js',
    './assets/vendor/quill.snow.css',
    './assets/vendor/alpine.js',
    './assets/vendor/tailwind.js',
    './assets/vendor/phosphor.js',
    './assets/vendor/phosphor/fill/style.css',
    './assets/vendor/phosphor/fill/Phosphor-Fill.woff2',
    './assets/vendor/phosphor/duotone/style.css',
    './assets/vendor/phosphor/duotone/Phosphor-Duotone.woff2',
    './assets/vendor/phosphor/thin/style.css',
    './assets/vendor/phosphor/thin/Phosphor-Thin.woff2',
    './assets/vendor/phosphor/bold/style.css',
    './assets/vendor/phosphor/bold/Phosphor-Bold.woff2',
    './assets/vendor/phosphor/light/style.css',
    './assets/vendor/phosphor/light/Phosphor-Light.woff2',
    './assets/vendor/phosphor/regular/style.css',
    './assets/vendor/phosphor/regular/Phosphor.woff2'
];

// Perform install & cache the initial static assets
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log('[Service Worker] Pre-caching offline asset frame');
            return cache.addAll(INITIAL_ASSETS);
        }).then(() => {
            return self.skipWaiting();
        })
    );
});

// Clean up stale caches on activation
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames.map((cache) => {
                    if (cache !== CACHE_NAME) {
                        console.log('[Service Worker] Clearing stale cache:', cache);
                        return caches.delete(cache);
                    }
                })
            );
        }).then(() => {
            return self.clients.claim();
        })
    );
});

// Cache first strategy with modern self-healing/fallback
self.addEventListener('fetch', (event) => {
    // Only handle GET requests (standard assets)
    if (event.request.method !== 'GET') return;

    const url = new URL(event.request.url);

    // CRITICAL: Force bypassing Service Worker cache for dynamic backend PHP API routing
    if (url.pathname.includes('api.php')) {
        return; // Direct network transit
    }

    // Filter requests to our own origin / standard protocol assets matching extension goals
    // Always fetch fresh app shell scripts; stale JS breaks Alpine/Quill sync.
    const isAppShellScript = url.pathname.endsWith('/app.js') || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/sw.js');

    if (url.origin === self.location.origin) {
        event.respondWith(
            isAppShellScript
                ? fetch(event.request).then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
                        const responseToCache = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
                    }
                    return networkResponse;
                }).catch(() => caches.match(event.request))
                : caches.match(event.request).then((cachedResponse) => {
                if (cachedResponse) {
                    // Serve immediately from cache, and perform a background update (Stale-While-Revalidate)
                    fetch(event.request).then((networkResponse) => {
                        if (networkResponse.status === 200) {
                            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
                        }
                    }).catch(() => {/* Offline fallback - ignore background reload errors */ });

                    return cachedResponse;
                }

                // Cache miss: attempt retrieval over network and store a copy for offline resilience
                return fetch(event.request).then((networkResponse) => {
                    if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
                        return networkResponse;
                    }
                    const responseToCache = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(event.request, responseToCache);
                    });
                    return networkResponse;
                }).catch((err) => {
                    // For navigation fetch requests, fallback to index.html if offline
                    if (event.request.mode === 'navigate') {
                        return caches.match('./index.html') || caches.match('./');
                    }
                    throw err;
                });
            })
        );
    }
});
