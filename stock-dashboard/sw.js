// 실시간 가상 주식 매매 PWA 서비스 워커.
// GitHub Pages 배포 폴더에는 index.html만 있으므로 report.html을 캐시하면
// 설치가 404로 실패해 옛 서비스 워커가 계속 남는다. 반드시 index.html을 쓴다.
const CACHE = "stock-analysis-v100";
const ASSETS = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./og-image.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.allSettled(ASSETS.map((asset) => cache.add(asset))))
      .then(() => self.skipWaiting())
  );
});

// 캐시 갱신은 Cache Storage만 지운다. localStorage(가상투자 상태·예약·즐겨찾기)는 건드리지 않는다.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  const isDashboard =
    event.request.mode === "navigate" ||
    url.pathname.endsWith("/stock-dashboard/") ||
    url.pathname.endsWith("/stock-dashboard/index.html");
  // 대시보드는 네트워크 우선이라 새 버전이 바로 보이고, 오프라인일 때만 캐시를 쓴다.
  if (isDashboard) {
    event.respondWith(
      fetch(event.request, { cache: "no-store" })
        .then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put("./index.html", copy));
          return resp;
        })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
