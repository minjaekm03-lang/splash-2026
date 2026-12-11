/* 2026 SPLASH 서비스 워커 — 백그라운드 웹 푸시 알림 */
/* eslint-disable no-restricted-globals */

const ICON = "/icon-192.png?v=3";
const DEFAULT_URL = "/home?tab=messages";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/* 페이지가 "지금 새 버전으로 바꿔 달라"고 알려 오면 대기 없이 활성화한다 */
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

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (err) {
    data = { body: event.data ? event.data.text() : "" };
  }

  const title = data.title || "2026 SPLASH";
  const body = data.body || "새 익명 쪽지가 도착했어요 💌";
  const url = data.url || DEFAULT_URL;
  const tag = data.tag || "splash-note";
  const threadId = data.threadId || "";

  event.waitUntil(
    (async () => {
      // 앱을 이미 보고 있을 때는 앱 안의 알림 배너가 대신하므로 시스템 알림을 두 번 띄우지 않는다.
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const appVisible = clients.some(
        (client) => sameOriginClient(client) && client.visibilityState === "visible"
      );
      if (appVisible) return;

      await self.registration.showNotification(title, {
        body,
        icon: ICON,
        badge: ICON,
        vibrate: [180, 80, 180],
        tag,
        renotify: true,
        data: { url, threadId },
      });
    })()
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const data = event.notification.data || {};
  const targetUrl = new URL(data.url || DEFAULT_URL, self.location.origin).href;
  const threadId = data.threadId || "";

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });

      for (const client of clients) {
        if (!sameOriginClient(client)) continue;
        try {
          await client.focus();
        } catch (err) {
          // focus가 거부되면 아래 postMessage만으로도 앱이 반응한다
        }
        // 이미 켜져 있는 앱은 새로고침 없이 쪽지 화면으로 이동
        client.postMessage({ type: "splash-open-thread", threadId, url: targetUrl });
        return;
      }

      await self.clients.openWindow(targetUrl);
    })()
  );
});

/* 브라우저가 구독을 갱신하면 서버 저장소도 다시 맞춘다 */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        let subscription = event.newSubscription;
        if (!subscription) {
          const res = await fetch("/api/push/subscribe", { credentials: "include" });
          const info = await res.json();
          if (!info || !info.publicKey) return;
          subscription = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(info.publicKey),
          });
        }
        await fetch("/api/push/subscribe", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: subscription.toJSON() }),
        });
      } catch (err) {
        // 조용히 넘어간다 (다음 앱 실행 때 다시 저장된다)
      }
    })()
  );
});

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = self.atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}
