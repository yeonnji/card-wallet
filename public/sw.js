/* 오프라인 실행: 화면은 네트워크 우선(새 배포 반영), 파일은 캐시 우선 */
const CACHE = 'card-wallet-v1';
const FONT_HOST = 'https://cdn.jsdelivr.net/';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const res = await fetch('./', { cache: 'no-cache' });
    const html = await res.clone().text();
    await cache.put('./', res);
    // 첫 방문만으로 오프라인에서 열리도록 index.html 이 참조하는 파일까지 저장한다
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
    await Promise.all(refs.map((u) => cache.add(new Request(u, { mode: 'cors' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('card-wallet-') && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const own = req.url.startsWith(self.registration.scope);
  if (req.method !== 'GET' || (!own && !req.url.startsWith(FONT_HOST))) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (req.mode === 'navigate') {
      try {
        const res = await fetch(req);
        if (res.ok) await cache.put('./', res.clone());
        return res;
      } catch {
        return (await cache.match('./')) ?? Response.error();
      }
    }
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) await cache.put(req, res.clone());
    return res;
  })());
});
