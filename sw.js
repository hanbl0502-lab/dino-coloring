// 오프라인용 service worker
// - 앱 파일 + 손 인식 모델: 설치 때 미리 캐시
// - MediaPipe(jsDelivr) 번들·wasm: 설치 때 가능하면 미리 캐시, 실패하면 처음 쓸 때 캐시
// - 앱 파일은 온라인이면 항상 새로 받고(HTTP 캐시도 건너뜀), 오프라인일 때만 캐시를 쓴다.
// 앱을 고치면 js/version.js 의 APP_VERSION 을 올린다(캐시 이름이 그 값을 따른다).

importScripts('./js/version.js');
const CACHE = `dino-coloring-${self.APP_VERSION}`;
const MP_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0'; // js/config.js 와 같게

const APP_FILES = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/main.js',
  './js/config.js',
  './js/version.js',
  './js/dinos.js',
  './js/hangul.js',
  './js/board.js',
  './js/input.js',
  './js/audio.js',
  './js/effects.js',
  './js/settings.js',
  './js/guard.js',
  './js/hand.js',
  './js/gesture.js',
  './js/oneEuro.js',
  './js/stars.js',
  './js/clap.js',
  './js/bubbles.js',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/models/hand_landmarker.task',
];

const CDN_FILES = [
  `${MP_BASE}/vision_bundle.mjs`,
  `${MP_BASE}/wasm/vision_wasm_internal.js`,
  `${MP_BASE}/wasm/vision_wasm_internal.wasm`,
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' — GitHub Pages 의 HTTP 캐시(10분)에 남은 예전 파일을 받지 않게
    await cache.addAll(APP_FILES.map((u) => new Request(u, { cache: 'reload' })));
    // CDN 은 실패해도 설치를 막지 않는다
    await Promise.allSettled(CDN_FILES.map(async (url) => {
      const res = await fetch(url, { mode: 'cors' });
      if (res.ok) await cache.put(url, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('dino-coloring-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 페이지 이동: 네트워크 먼저, 안 되면 캐시된 index.html
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetchFresh(req);
        if (res.ok) {
          const cache = await caches.open(CACHE);
          cache.put('./index.html', res.clone());
        }
        return res;
      } catch {
        return (await caches.match('./index.html')) || (await caches.match('./')) || Response.error();
      }
    })());
    return;
  }

  // MediaPipe CDN: 캐시 먼저 (버전 고정이라 바뀌지 않는다)
  if (url.href.startsWith(MP_BASE)) {
    event.respondWith(cacheFirst(req));
    return;
  }

  if (url.origin === self.location.origin) {
    // 모델은 크고 바뀌지 않으니 캐시 먼저
    if (url.pathname.endsWith('.task')) {
      event.respondWith(cacheFirst(req));
      return;
    }
    // 나머지 앱 파일: 네트워크 먼저(새 버전 바로 반영), 오프라인이면 캐시
    event.respondWith(networkFirst(req));
  }
});

async function cacheFirst(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const cache = await caches.open(CACHE);
    cache.put(req, res.clone());
  }
  return res;
}

// HTTP 캐시를 건너뛰고(서버에 확인) 받되, 3초 안에 안 오면 실패로 본다(느린 네트워크에서 오래 멈추지 않게)
function fetchFresh(req) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), 3000);
    fetch(req, { cache: 'no-cache' }).then((res) => { clearTimeout(timer); resolve(res); }, (e) => { clearTimeout(timer); reject(e); });
  });
}

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetchFresh(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) || Response.error();
  }
}
