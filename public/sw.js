// 최소 서비스워커: PWA 설치 가능 조건(fetch 핸들러)만 충족시키고, 캐싱은 하지 않는다.
// 모든 요청은 그대로 네트워크로 전달되므로 서비스 동작은 서비스워커가 없을 때와 같다.
// 푸시/오프라인 캐시가 필요해지면 이 파일을 확장한다.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // respondWith를 호출하지 않으면 브라우저가 기본 네트워크 처리를 그대로 수행한다.
});
