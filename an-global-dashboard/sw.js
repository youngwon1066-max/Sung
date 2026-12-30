/* AN Global Dashboard 서비스 워커 (scope: /Sung/an-global-dashboard/)
   - 화면·자산 모두 네트워크 우선 → 새 버전을 올리면 다음 접속에 바로 반영
   - 오프라인이거나 응답이 실패하면 캐시로 폴백
   - 주의: 같은 출처의 다른 앱(/Sung/ 피클마린트래킹, /Sung/platts-an/) 캐시는 건드리지 않는다.
     캐시 정리도 'an-global-' 접두어가 붙은 것만 지운다. */
const VERSION = 'an-global-v24';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      Promise.all(SHELL.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.indexOf('an-global-') === 0 && k !== VERSION)
            .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;

  // 화면 이동: 네트워크 우선(HTTP 캐시 건너뛰고 재검증 — GitHub Pages max-age=600 로 새 버전이 늦게 보이는 것 방지) → 실패 시 캐시 index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put('./index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 같은 출처 정적 자산: 네트워크 우선 + 캐시 갱신, 실패 시 캐시
  if (sameOrigin) {
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // 외부 리소스: 네트워크 우선 + 캐시 폴백
  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req))
  );
});
