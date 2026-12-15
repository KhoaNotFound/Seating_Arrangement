// Service worker của app (vite.config.js điền phiên bản và danh sách tệp lúc build thành dist/sw.js).
// - Lần mở đầu: lưu sẵn mọi tệp của app vào bộ nhớ trình duyệt.
// - Mở trang: lấy bản mới từ máy chủ; máy chủ không phản hồi hoặc trả lỗi thì dùng bản đã lưu.
// - Chưa có bản lưu mà máy chủ lỗi: hiện trang "đang bảo trì" thay cho trang lỗi của trình duyệt.
// Danh sách học sinh không đi qua đây: file chỉ được đọc trong trang, không gửi lên mạng.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = `xcn-${VERSION}`;
const NETWORK_TIMEOUT = 6000;

const MAINTENANCE_HTML = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Đang bảo trì - Xếp chỗ ngồi phòng thi</title></head>
<body style="margin:0;font-family:system-ui,'Segoe UI',Arial,sans-serif;background:#f8fafc;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:1.5rem;box-sizing:border-box">
<div style="max-width:32rem;text-align:center;font-size:1.15rem;line-height:1.6">
<h1 style="font-size:1.7rem;margin:0 0 .75rem">Web đang bảo trì</h1>
<p style="margin:0 0 1.25rem">Trang xếp chỗ ngồi phòng thi đang được bảo trì hoặc tạm thời không truy cập được. Vui lòng thử lại sau ít phút.</p>
<button onclick="location.reload()" style="font:inherit;padding:.6rem 1.4rem;border-radius:.5rem;border:0;background:#1d4ed8;color:#fff;cursor:pointer">Thử lại</button>
</div></body></html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // Lưu từng tệp, tệp nào lỗi thì bỏ qua để không làm hỏng cả lần cài.
      await Promise.all(FILES.map((f) => cache.add(f).catch(() => {})));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key.startsWith('xcn-') && key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

async function cachedPage() {
  const cache = await caches.open(CACHE);
  return (await cache.match('./')) || (await caches.match('./', { ignoreSearch: true }));
}

function maintenance() {
  return new Response(MAINTENANCE_HTML, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

/** Trang chính của app: thư mục gốc của phạm vi service worker hoặc index.html trong đó. */
function isAppPage(url) {
  const root = new URL(self.registration.scope).pathname;
  const path = new URL(url).pathname;
  return path === root || path === `${root}index.html`;
}

async function handleNavigation(request) {
  const appPage = isAppPage(request.url);
  try {
    const res = await withTimeout(fetch(request), NETWORK_TIMEOUT);
    if (res.ok) {
      if (appPage && !res.redirected) {
        const cache = await caches.open(CACHE);
        await cache.put('./', res.clone());
      }
      return res;
    }
    // Máy chủ trả lỗi 5xx (sự cố), hoặc trang chính trả lỗi (trang bị gỡ): dùng bản đã lưu.
    if (res.status >= 500 || appPage) return (await cachedPage()) || maintenance();
    return res; // đường dẫn sai: để máy chủ hiện trang 404 của app
  } catch {
    // Không kết nối được hoặc quá lâu không phản hồi.
    return (appPage && (await cachedPage())) || maintenance();
  }
}

async function handleAsset(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  try {
    const res = await fetch(request);
    if (res.ok && new URL(request.url).origin === self.location.origin) {
      const cache = await caches.open(CACHE);
      cache.put(request, res.clone());
    }
    return res;
  } catch (err) {
    const again = await caches.match(request, { ignoreSearch: true });
    if (again) return again;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(handleNavigation(request));
  else event.respondWith(handleAsset(request));
});
