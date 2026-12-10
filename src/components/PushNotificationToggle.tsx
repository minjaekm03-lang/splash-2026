"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, BellRing, BellOff, Loader2, Share, Smartphone } from "lucide-react";

type PushState =
  | "loading"
  | "off"
  | "on"
  | "working"
  | "denied"
  | "ios"
  | "unsupported"
  | "error";

interface PushNotificationToggleProps {
  /** 이미 켜져 있으면 아무것도 그리지 않는다 (홈처럼 자주 보는 자리) */
  hideWhenOn?: boolean;
}

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

function isIosDevice(): boolean {
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

function isStandaloneApp(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * "🔔 쪽지 알림 켜기" 토글.
 * 홈·익명쪽지 상단에 놓여, 앱이 꺼져 있어도 오는 백그라운드 푸시를 켜고 끈다.
 */
export function PushNotificationToggle({ hideWhenOn = false }: PushNotificationToggleProps) {
  const [state, setState] = useState<PushState>("loading");
  const [note, setNote] = useState("");

  // 켜져 있으면 서버 저장소도 최신 상태로 맞춰 둔다 (endpoint가 바뀐 경우 대비)
  const syncSubscription = useCallback(
    async (subscription: PushSubscription) => {
      try {
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: subscription.toJSON() }),
        });
      } catch {
        // 다음에 다시 시도된다
      }
    },
    []
  );

  useEffect(() => {
    let alive = true;

    const detect = async () => {
      if (typeof window === "undefined") return;

      if (isIosDevice() && !isStandaloneApp()) {
        if (alive) setState("ios");
        return;
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        if (alive) setState("unsupported");
        return;
      }
      if (typeof Notification !== "undefined" && Notification.permission === "denied") {
        if (alive) setState("denied");
        return;
      }

      try {
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        const existing = await registration.pushManager.getSubscription();
        if (!alive) return;
        if (existing) {
          setState("on");
          void syncSubscription(existing);
        } else {
          setState("off");
        }
      } catch {
        if (alive) setState("off");
      }
    };

    void detect();
    return () => {
      alive = false;
    };
  }, [syncSubscription]);

  const enable = useCallback(async () => {
    setNote("");
    setState("working");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }

      let publicKey = VAPID_PUBLIC_KEY;
      if (!publicKey) {
        const res = await fetch("/api/push/subscribe", { cache: "no-store" });
        const info = await res.json();
        publicKey = typeof info?.publicKey === "string" ? info.publicKey : "";
      }
      if (!publicKey) {
        setState("error");
        setNote("알림 설정이 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
        });
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      if (!res.ok) throw new Error(`save failed (${res.status})`);

      setState("on");
    } catch {
      setState("error");
      setNote("알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  }, []);

  const disable = useCallback(async () => {
    setNote("");
    setState("working");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        try {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: subscription.endpoint }),
          });
        } catch {
          // 서버 정리가 실패해도 브라우저 구독은 해제한다
        }
        await subscription.unsubscribe();
      }
      setState("off");
    } catch {
      setState("error");
      setNote("알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요.");
    }
  }, []);

  if (state === "loading" || state === "unsupported") return null;
  if (state === "on" && hideWhenOn) return null;

  if (state === "on") {
    return (
      <div className="rounded-[18px] bg-white/[0.04] border border-white/10 px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[11px] sm:text-xs font-bold text-[#1EC8FF]">
          <BellRing className="w-3.5 h-3.5 shrink-0" />
          쪽지 알림 켜짐 · 앱을 꺼둬도 알려드려요
        </div>
        <button
          type="button"
          onClick={disable}
          className="text-[11px] font-bold text-zinc-500 hover:text-zinc-300 transition-colors shrink-0"
        >
          끄기
        </button>
      </div>
    );
  }

  if (state === "ios") {
    return (
      <div className="rounded-[22px] bg-white/[0.04] border border-white/10 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-white/[0.06] border border-white/15 flex items-center justify-center text-zinc-300 shrink-0">
          <Smartphone className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-black text-white">
            홈 화면에 추가하면 쪽지 알림을 켤 수 있어요
          </p>
          <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">
            사파리 <Share className="inline w-3 h-3 -mt-0.5" /> 공유 → 홈 화면에 추가 후,
            홈 화면의 SPLASH로 열어 주세요.
          </p>
        </div>
      </div>
    );
  }

  if (state === "denied") {
    return (
      <div className="rounded-[22px] bg-white/[0.04] border border-white/10 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-white/[0.06] border border-white/15 flex items-center justify-center text-zinc-400 shrink-0">
          <BellOff className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-black text-white">알림이 꺼져 있어요</p>
          <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">
            폰 설정에서 SPLASH 알림을 허용하면 쪽지 알림을 켤 수 있어요.
          </p>
        </div>
      </div>
    );
  }

  const busy = state === "working";

  return (
    <div className="rounded-[22px] bg-gradient-to-r from-[#1EC8FF]/14 via-[#2563EB]/10 to-[#14141A] border border-[#1EC8FF]/35 p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-2xl bg-[#1EC8FF]/18 border border-[#1EC8FF]/45 flex items-center justify-center text-[#1EC8FF] shrink-0">
        <Bell className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs sm:text-sm font-black text-white">
          {state === "error" ? "쪽지 알림" : "쪽지 알림 켜기"}
        </p>
        <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">
          {note || "앱을 꺼둬도 새 쪽지가 오면 폰이 알려드려요."}
        </p>
      </div>
      <button
        type="button"
        onClick={enable}
        disabled={busy}
        className="shrink-0 px-3.5 py-2 rounded-full bg-[#1EC8FF] text-black text-[11px] sm:text-xs font-black active:scale-95 disabled:opacity-60 transition-all flex items-center gap-1.5"
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />}
        {busy ? "켜는 중" : "알림 켜기"}
      </button>
    </div>
  );
}
