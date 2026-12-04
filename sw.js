// Geld-Ampel: hält die App offline verfügbar.
// Bei einer neuen Version die Nummer in CACHE erhöhen.
const CACHE = 'geld-ampel-v3';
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

// Die App-Seite selbst: mit Internet immer frisch laden (so kommt eine neue Version sofort an),
// ohne Internet oder bei sehr langsamem Netz die gespeicherte Version nehmen.
// Alles andere (Icons, Schrift): erst aus dem Speicher, im Hintergrund auffrischen.
function store(req, res) {
  if (res && res.ok) {
    const copy = res.clone();
    return caches.open(CACHE).then((c) => c.put(req, copy)).then(() => res, () => res);
  }
  return res;
}

function offline() {
  return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    const network = fetch(req, { cache: 'no-store' }).then((res) => store(req, res));
    const slow = new Promise((resolve) => setTimeout(resolve, 4000));
    const cached = () => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'));
    event.waitUntil(network.catch(() => undefined));
    event.respondWith(
      Promise.race([network.then((res) => (res && res.ok ? res : null), () => null), slow.then(() => null)])
        .then((res) => res || cached().then((hit) => hit || network.catch(() => null)))
        .then((res) => res || offline())
    );
    return;
  }

  const network = fetch(req).then((res) => store(req, res)).catch(() => null);
  event.waitUntil(network.then(() => undefined));
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => hit || network.then((res) => res || offline()))
  );
});
