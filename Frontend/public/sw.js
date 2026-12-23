// Lets the app open with no internet (needed for the Quick bill screen).
// Network first: online you always get the latest site; offline the last saved copy.
// The API is never cached, so data is always live or clearly unavailable.
// ponytail: old asset files stay in the cache after deploys (small); clear by bumping CACHE.
const CACHE = 'tmc-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io') || url.pathname === '/home.html') return; // home.html is the public website, not the app
  const key = req.mode === 'navigate' ? '/index.html' : req; // every page is the same app
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(key, copy));
        }
        return res;
      })
      .catch(() => caches.match(key).then((hit) => hit || Response.error()))
  );
});
