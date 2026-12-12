/* 얼리 던 · EARLY DAWN — 오프라인 셸 (체험용)
   코드/HTML은 network-first로 항상 최신을 쓰고, 실패 시 캐시로 대체합니다. */
const CACHE = 'early-dawn-v5';
const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/style.css',
  '/assets/app.js',
  '/assets/hero-night.jpg',
  '/assets/report-before.jpg',
  '/assets/report-after.jpg',
  '/assets/icon-192.png',
  '/assets/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => Promise.all(
      SHELL.map((url) => fetch(url, { cache: 'reload' }).then((res) => res.ok && cache.put(url, res)).catch(() => {}))
    ))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 외부 출처(도로명 주소 검색용 t1.daumcdn.net 등)는 SW가 가로채지 않고 그대로 네트워크로 통과시킵니다.
  if (url.origin !== location.origin) return;

  // 이미지: 캐시 우선
  if (/\.(png|jpe?g|webp|svg|ico)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }))
    );
    return;
  }

  // HTML·CSS·JS: 네트워크 우선, 실패 시 캐시
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('/index.html') : undefined)))
  );
});
