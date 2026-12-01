// Offline support: the page and its files come from the cache when there's no network.
// Opening books, chess.com and lichess lookups always go to the network (they need it anyway).
const CACHE = 'gambit-lab-v6'; // bump to drop old caches

// Hosts like GitHub Pages can't send these headers, so the worker adds them to the page and its own files (the
// engine's worker script needs them too). They unlock the multi-threaded engine from the second visit on.
function isolate(res) {
  if (!res) return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

self.addEventListener('install', (e) => {
  // The page names its built files (hashed names), so the very first visit is enough to work offline.
  e.waitUntil(
    (async () => {
      const page = await (await fetch('./')).text();
      const assets = [...page.matchAll(/(?:src|href)="(?:\.?\/)?(assets\/[^"]+)"/g)].map((m) => './' + m[1]);
      // Plus the phone engine (lite, ~2 MB a build). Desktop's 99 MB engine is cached on first use instead.
      const lite = ['stockfish-19-lite.js', 'stockfish-19-lite.wasm', 'stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm'].map((f) => './stockfish/' + f);
      await (await caches.open(CACHE)).addAll(['./', './manifest.webmanifest', './icon.svg', './icon-192.png', ...assets, ...lite]);
    })(),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const put = (req, res) => {
  if (res.ok) caches.open(CACHE).then((c) => c.put(req, res));
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (url.origin !== location.origin && !fonts) return;

  if (req.mode === 'navigate') {
    // Newest page when online, so updates arrive; the cached one when offline.
    e.respondWith(
      fetch(req)
        .then((res) => (put('./', res.clone()), isolate(res)))
        .catch(() => caches.match('./', { ignoreVary: true }).then(isolate)),
    );
    return;
  }
  // Built files have hashed names and the engine never changes: cache first.
  const own = url.origin === location.origin;
  e.respondWith(
    caches
      .match(req, { ignoreVary: true })
      .then((hit) => hit || fetch(req).then((res) => (put(req, res.clone()), res)))
      .then((res) => (own ? isolate(res) : res)),
  );
});
