/* The build supplies the release ID and the paths emitted into dist. */
const scope = new URL(self.registration.scope);
const index = new URL('index.html', scope);
const assets = new Set(build.precache.map((path) => new URL(path, scope).href));
const cachePrefix = `app-shell:${scope.href}:`;
const cacheName = `${cachePrefix}${build.release}`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const outdated = names.filter((name) => name.startsWith(cachePrefix) && name !== cacheName);
    await Promise.all(outdated.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;

  const url = new URL(request.url);
  const isEntry = request.mode === 'navigate' && url.origin === scope.origin &&
    (url.pathname === scope.pathname || url.pathname === index.pathname);
  const asset = isEntry ? index.href : url.href;
  if (!assets.has(asset)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(asset)) ?? fetch(request);
  })());
});
