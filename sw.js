// Service worker di Sensei English: permette di studiare le flashcard senza Internet
const CACHE = "sensei-v1"; // cambiare numero per svuotare la vecchia cache
const FILES = [
  "vocab.html",
  "dashboard.html",
  "shared.js",
  "theme.css",
  "manifest.json",
  "icons/icon-192.png",
  "icons/icon-512.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("sensei-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Prima la rete (così si vedono gli aggiornamenti), la cache se non c'è connessione
self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  // le chiamate all'API di Anthropic non passano dal service worker
  if (request.method !== "GET" || url.origin !== location.origin) return;

  const isCached = FILES.some(file => new URL(file, self.registration.scope).pathname === url.pathname);

  event.respondWith(
    fetch(request)
      .then(response => {
        if (isCached && response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then(cache => cache.put(url.pathname, copy)));
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // offline, le pagine non salvate (la chat) portano alle flashcard
        if (request.mode === "navigate") return Response.redirect("vocab.html");
        return Response.error();
      })
  );
});
