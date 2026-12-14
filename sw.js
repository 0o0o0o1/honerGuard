// ==================================================
// 서비스 워커: 홈 화면 앱으로 설치할 수 있게 해 주고,
// 인터넷이 끊겼을 때는 마지막으로 본 화면을 보여 줘요.
//
// 항상 인터넷에서 최신 파일을 먼저 받아요(네트워크 우선).
// 그래서 GitHub에 새로 올리면 앱에도 바로 반영돼요.
// ==================================================

const CACHE = "honorguard-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  // 예전 버전 캐시 정리
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;

  // 다른 사이트 요청, 저장 요청, 노래 파일(부분 요청)은 건드리지 않음
  if (req.method !== "GET") return;
  if (new URL(req.url).origin !== self.location.origin) return;
  if (req.headers.has("range")) return;

  // 휴대폰이 기억해 둔 예전 파일 말고, 항상 서버에 새 버전이 있는지 확인하고 받아요
  const fresh = new Request(req.url, { cache: "no-cache", credentials: "same-origin" });

  event.respondWith(
    fetch(fresh)
      .then(res => {
        if (res.ok && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
