const CACHE_NAME = "tpsschool-shell-v24";
const APP_SHELL = [
  "./", "./index.html", "./style.css", "./performance.css", "./upload.html",
  "./app.js", "./assets/Fahhh- sound effect (HD).mp3", "./theme.js",
  "./manifest.webmanifest", "./icon.svg", "./sunnyclass-logo.svg",
  "./privacy-policy.html", "./about.html"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async path => {
      try { await cache.add(path); }
      catch (error) { console.warn("Could not cache:", path, error); }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  const isStaticAsset = ["style", "script", "image", "font", "manifest", "worker"].includes(request.destination);

  if (isStaticAsset) {
    const updatePromise = fetch(request).then(async response => {
      if (response.ok) {
        const copy = response.clone();
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, copy);
      }
      return response;
    });
    event.waitUntil(updatePromise.then(() => undefined).catch(() => undefined));
    event.respondWith((async () => {
      const cached = await caches.match(request, { ignoreSearch: true });
      if (cached) return cached;
      try { return await updatePromise; }
      catch (_) { return Response.error(); }
    })());
    return;
  }

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === "navigate") {
        return (await caches.match("./index.html")) || Response.error();
      }
      return Response.error();
    })
  );
});
