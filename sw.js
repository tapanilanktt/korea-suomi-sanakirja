const CACHE_NAME = 'korea-suomi-v3';

const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './app.js',
    './manifest.json',
    './sanakirja.csv',
    './korean_ruokalajit.csv',
    './icon-192.png',
    './icon-512.png'
];

// Asennus: ladataan kaikki tiedostot välimuistiin
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(ASSETS_TO_CACHE);
        })
    );
    self.skipWaiting();
});

// Aktivointi: siivotaan vanhat välimuistit jos versio (CACHE_NAME) vaihtuu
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

// Haku: palautetaan tiedosto välimuistista, tai ladataan verkosta
self.addEventListener('fetch', (event) => {
    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            return cachedResponse || fetch(event.request);
        })
    );
});