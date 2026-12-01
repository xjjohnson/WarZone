// Offline shell for the V2 pages. Pages (HTML) come from the network first, so a new release shows on the next open,
// and fall back to the cache offline; the hashed scripts and styles they load are served from the cache first. Map packs are cached by the pack loader (src/packs.ts), and V1 under /classic/ is left alone.
const CACHE = 'frontline-shell-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('frontline-shell-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/classic/') || u.pathname.includes('/packs/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (e.request.mode === 'navigate' || u.pathname.endsWith('.html') || u.pathname.endsWith('/')) {
      try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) cache.put(e.request, r.clone()); return r; }
      catch { return (await cache.match(e.request)) ?? new Response('Offline', { status: 503 }); }
    }
    const hit = await cache.match(e.request, { ignoreSearch: false });
    const net = fetch(e.request).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) ?? new Response('Offline', { status: 503 });
  })());
});
// The page lists what it loaded; saving those files on the first visit makes the second one work offline.
self.addEventListener('message', (e) => {
  const urls = (e.data && e.data.cache) || [];
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const url of urls) {
      const u = new URL(url, location.href);
      if (u.origin !== location.origin || u.pathname.includes('/classic/') || u.pathname.includes('/packs/')) continue;
      if (!(await cache.match(u.href))) { try { const r = await fetch(u.href); if (r.ok) await cache.put(u.href, r); } catch { /* skip */ } }
    }
  })());
});
