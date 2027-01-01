const CACHE_NAME = 'korea-suomi-v33';

const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './search.js',
    './feedback.js',
    './korean.js',
    './keyboard.js',
    './app.js',
    './manifest.json',
    './sanakirja.csv',
    './korean_ruokalajit.csv',
    './hanja_merkit.csv',
    './kpop_sanasto.csv',
    './icon-192.png',
    './icon-512.png'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(ASSETS_TO_CACHE);
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.map((key) => {
                    if (key !== CACHE_NAME) {
                        return caches.delete(key);
                    }
                })
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            return cachedResponse || fetch(event.request);
        })
    );
});