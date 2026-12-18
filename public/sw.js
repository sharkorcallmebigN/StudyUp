/* StudyUp service worker: keeps the app shell fast and gives a clean offline page. */
const VERSION = "studyup-shell-v1";
const APP_SHELL = "/index.html";
const OFFLINE_PAGE = "/offline.html";
const PRECACHE = [
  "/",
  APP_SHELL,
  OFFLINE_PAGE,
  "/manifest.webmanifest",
  "/favicon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-192.png",
  "/icons/maskable-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(VERSION);
      await Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: "reload" }))));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

function isCacheable(response) {
  return response && response.ok && response.type === "basic";
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  // Page visits: network first, then the cached app shell, then the offline page.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (isCacheable(response)) {
            const cache = await caches.open(VERSION);
            cache.put(APP_SHELL, response.clone());
          }
          return response;
        } catch {
          const cache = await caches.open(VERSION);
          const shell = await cache.match(APP_SHELL);
          if (shell) return shell;
          const offline = await cache.match(OFFLINE_PAGE);
          if (offline) return offline;
          return new Response("StudyUp is offline. Check your connection and try again.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          });
        }
      })(),
    );
    return;
  }

  // Static files (JS, CSS, fonts, icons): cache first so the installed app opens fast.
  event.respondWith(
    (async () => {
      const cache = await caches.open(VERSION);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (isCacheable(response)) {
          cache.put(request, response.clone());
        }
        return response;
      } catch {
        if (request.destination === "document") {
          const offline = await cache.match(OFFLINE_PAGE);
          if (offline) return offline;
        }
        return new Response("", { status: 504, statusText: "Offline" });
      }
    })(),
  );
});
