// Geld-Ampel: hält die App offline verfügbar.
// Bei einer neuen Version die Nummer in CACHE erhöhen.
const CACHE = 'geld-ampel-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './fonts/lexend-latin-400-normal.woff2',
  './fonts/lexend-latin-700-normal.woff2'
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('geld-ampel-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Erst aus dem Speicher antworten (schnell, auch offline), im Hintergrund die neue Version holen.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const network = fetch(req)
    .then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        return caches.open(CACHE).then((c) => c.put(req, copy)).then(() => res, () => res);
      }
      return res;
    })
    .catch(() => null);
  event.waitUntil(network.then(() => undefined));
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) =>
      hit || network.then((res) => res || (req.mode === 'navigate' ? caches.match('./index.html') : null))
        .then((res) => res || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))
    )
  );
});
