/* TYPE FIGHTER: KEYBOARD CLASH - service-worker.js
 * キャッシュ戦略:
 *  - インストール時にアプリシェル(下記 APP_SHELL)を事前キャッシュ
 *  - ナビゲーション: ネットワーク優先 → 失敗時にキャッシュの index.html
 *  - 静的ファイル: キャッシュ優先 + 裏でネットワーク更新 (stale-while-revalidate)
 *  - 更新: APP_VERSION を変更するとキャッシュ名が変わり、旧キャッシュは activate 時に削除
 *  - 新SWは「待機」状態で止まり、ページ側の通知で SKIP_WAITING を受けて有効化
 * すべて相対パス。登録時のスコープ(= このファイルのあるディレクトリ)に従う。
 */
const APP_VERSION = "1.0.0";
const CACHE_PREFIX = "typefighter-cache-";
const CACHE_NAME = CACHE_PREFIX + APP_VERSION;

const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./js/main.js",
  "./js/game.js",
  "./js/typing.js",
  "./js/audio.js",
  "./js/data.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        // 1ファイルの失敗で全体が失敗しないよう個別に追加
        await Promise.all(
          APP_SHELL.map(async (url) => {
            try {
              const res = await fetch(url, { cache: "reload" });
              if (res && res.ok) await cache.put(url, res);
            } catch (e) {
              /* 取得失敗は無視(次回アクセス時に再試行) */
            }
          })
        );
      } catch (e) {
        /* キャッシュ不可でも動作継続 */
      }
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        );
      } catch (e) {
        /* 古いキャッシュの削除失敗は無視 */
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data === "SKIP_WAITING" || (data && data.type === "SKIP_WAITING")) {
    self.skipWaiting();
  } else if (data && data.type === "GET_VERSION" && event.source) {
    event.source.postMessage({ type: "VERSION", version: APP_VERSION });
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 外部リクエストには介入しない

  // ページ遷移: ネットワーク優先、失敗時はキャッシュのindex.html
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(req);
          try {
            const cache = await caches.open(CACHE_NAME);
            cache.put("./index.html", fresh.clone());
          } catch (e) { /* 無視 */ }
          return fresh;
        } catch (e) {
          const cached =
            (await caches.match(req, { ignoreSearch: true })) ||
            (await caches.match("./index.html")) ||
            (await caches.match("./"));
          if (cached) return cached;
          return new Response(
            "<!DOCTYPE html><meta charset=utf-8><title>オフライン</title><p>オフラインです。一度オンラインで開いた後にご利用ください。</p>",
            { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        }
      })()
    );
    return;
  }

  // 静的ファイル: stale-while-revalidate
  event.respondWith(
    (async () => {
      const cached = await caches.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then(async (res) => {
          if (res && res.ok && res.type === "basic") {
            try {
              const cache = await caches.open(CACHE_NAME);
              await cache.put(req, res.clone());
            } catch (e) { /* 無視 */ }
          }
          return res;
        })
        .catch(() => null);
      if (cached) {
        network.catch(() => null);
        return cached;
      }
      const res = await network;
      if (res) return res;
      return new Response("", { status: 504, statusText: "Offline" });
    })()
  );
});