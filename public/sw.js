/* 2026 SPLASH — 주말 수영 투표 웹 푸시 서비스 워커 (알림 + 앱 아이콘 배지) */
/* fetch 이벤트는 가로채지 않는다 (앱 업데이트·네트워크 요청을 방해하지 않도록). */
/* eslint-disable no-restricted-globals */

const ICON = "/icon-192.png?v=3";
const DEFAULT_URL = "/home";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/* 페이지가 새 서비스 워커로 바로 넘어가 달라고 알려 올 때 */
self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "splash-skip-waiting") self.skipWaiting();
});

function sameOriginClient(client) {
  try {
    return new URL(client.url).origin === self.location.origin;
  } catch (err) {
    return false;
  }
}

async function setBadge(count) {
  try {
    if (
      self.registration &&
      typeof self.registration.setAppBadge === "function"
    ) {
      await self.registration.setAppBadge(count).catch(() => {});
      return;
    }
  } catch (err) {
    /* 배지 미지원 브라우저는 조용히 넘어간다 */
  }
  try {
    if (self.navigator && typeof self.navigator.setAppBadge === "function") {
      await self.navigator.setAppBadge(count).catch(() => {});
    }
  } catch (err) {
    /* ignore */
  }
}

async function clearBadge() {
  try {
    if (
      self.registration &&
      typeof self.registration.clearAppBadge === "function"
    ) {
      await self.registration.clearAppBadge().catch(() => {});
      return;
    }
  } catch (err) {
    /* ignore */
  }
  try {
    if (self.navigator && typeof self.navigator.clearAppBadge === "function") {
      await self.navigator.clearAppBadge().catch(() => {});
    }
  } catch (err) {
    /* ignore */
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (err) {
    data = { body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "2026 SPLASH";
  const body = data.body || "";
  const url = data.url || DEFAULT_URL;
  const tag = data.tag || "splash-swim-vote";
  const badgeCount =
    typeof data.badgeCount === "number" && data.badgeCount > 0
      ? data.badgeCount
      : 1;

  event.waitUntil(
    (async () => {
      await setBadge(badgeCount);
      await self.registration.showNotification(title, {
        body,
        icon: ICON,
        badge: ICON,
        vibrate: [180, 80, 180],
        tag,
        renotify: true,
        data: { url },
      });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  let targetUrl = DEFAULT_URL;
  try {
    targetUrl = new URL(data.url || DEFAULT_URL, self.location.origin).href;
  } catch (err) {
    targetUrl = self.location.origin + DEFAULT_URL;
  }

  event.waitUntil(
    (async () => {
      await clearBadge();
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of clients) {
        if (!sameOriginClient(client)) continue;
        let focused = false;
        try {
          await client.focus();
          focused = true;
        } catch (err) {
          /* focus가 거부되면 아래에서 새 창으로 연다 */
        }
        if (!focused) continue;
        try {
          client.postMessage({ type: "splash-open-url", url: targetUrl });
        } catch (err) {
          /* ignore */
        }
        return;
      }
      await self.clients.openWindow(targetUrl);
    })()
  );
});
