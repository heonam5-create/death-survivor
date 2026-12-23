// 주식 자동 분석 PWA 서비스 워커.
// HTTPS(또는 localhost)로 호스팅했을 때만 등록된다. file:// 첨부 파일에서는 동작하지 않는다.
const CACHE = "stock-analysis-v12";
const ASSETS = ["./report.html", "./manifest.json", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

// 캐시 갱신은 Cache Storage만 지운다. localStorage(가상투자 상태·관심태그·탭 선택)는 건드리지 않는다.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  // 대시보드는 매일 갱신되므로 네트워크 우선, 실패 시 캐시
  if (url.pathname.endsWith("report.html") || event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put("./report.html", copy));
          return resp;
        })
        .catch(() => caches.match("./report.html"))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
