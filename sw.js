// 인터넷이 있으면 새 화면을 받고, 없으면 저장해 둔 화면을 씁니다.
const CACHE = 'calmemo-v3';
const FILES = ['./', 'index.html', 'holidays.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 인터넷이 느리면 3초만 기다리고 저장해 둔 화면을 씁니다.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    });
    net.catch(() => {});
    const cached = await cache.match(e.request, { ignoreSearch: true });
    if (!cached) {
      try { return await net; } catch (err) { return (await cache.match('index.html')) || Response.error(); }
    }
    const timeout = new Promise(r => setTimeout(() => r(cached), 3000));
    try { return await Promise.race([net, timeout]); } catch (err) { return cached; }
  })());
});
