"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, BellRing, BellOff, Loader2, Share, Smartphone } from "lucide-react";

type PushState =
  | "loading"
  | "off"
  | "on"
  | "working"
  | "denied"
  | "blocked"
  | "inapp"
  | "ios"
  | "unsupported"
  | "error";

interface PushNotificationToggleProps {
  /** 이미 켜져 있으면 아무것도 그리지 않는다 (홈처럼 자주 보는 자리) */
  hideWhenOn?: boolean;
}

/** 대시보드 값에 따옴표·개행·공백이 섞여도 안전하게 쓴다 */
function normalizeKey(raw: string): string {
  return raw.trim().replace(/^["']+|["']+$/g, "").replace(/\s+/g, "");
}

const VAPID_PUBLIC_KEY = normalizeKey(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "");

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  if (output.length === 0) throw new Error("empty VAPID key");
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

/** 카톡·인스타 등 인앱 브라우저는 알림 권한 창 자체를 띄우지 못한다 */
function isInAppBrowser(): boolean {
  const ua = navigator.userAgent;
  const markers = [
    "KAKAOTALK",
    "NAVER(",
    "Instagram",
    "FBAN",
    "FBAV",
    "Line/",
    "Daum",
    "Twitter",
    "Threads",
    "everytimeApp",
    "Snapchat",
  ];
  if (markers.some((marker) => ua.includes(marker))) return true;
  // 안드로이드 WebView (인앱 브라우저 공통 표식)
  return /\bwv\b/.test(ua) && /Android/.test(ua);
}

/** ready/권한 요청이 영영 안 끝나는 경우에도 스피너에 갇히지 않게 한다 */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error(`${label} timeout`)), ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function subscribeErrorNote(error: unknown): string {
  const name =
    error && typeof error === "object" && "name" in error
      ? String((error as { name?: unknown }).name)
      : "";
  if (name === "NotAllowedError") {
    return "폰 설정에서 브라우저 알림이 막혀 있어요. 설정 → 알림에서 이 브라우저를 허용해 주세요.";
  }
  if (name === "AbortError") {
    return "구글 푸시 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
  if (name === "InvalidAccessError" || name === "InvalidStateError") {
    return "알림 키 설정이 올바르지 않아요. 관리자에게 알려 주세요.";
  }
  return "알림 구독을 만들지 못했어요. 잠시 후 다시 시도해 주세요.";
}

/**
 * "🔔 쪽지 알림 켜기" 토글.
 * 홈·익명쪽지 상단에 놓여, 앱이 꺼져 있어도 오는 백그라운드 푸시를 켜고 끈다.
 */
export function PushNotificationToggle({ hideWhenOn = false }: PushNotificationToggleProps) {
  const [state, setState] = useState<PushState>("loading");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);

  // 켜져 있으면 서버 저장소도 최신 상태로 맞춰 둔다 (endpoint가 바뀐 경우 대비)
  const syncSubscription = useCallback(async (subscription: PushSubscription) => {
    try {
      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
    } catch {
      // 다음에 다시 시도된다
    }
  }, []);

  useEffect(() => {
    let alive = true;

    const detect = async () => {
      if (typeof window === "undefined") return;

      if (isInAppBrowser()) {
        if (alive) setState("inapp");
        return;
      }
      if (isIosDevice() && !isStandaloneApp()) {
        if (alive) setState("ios");
        return;
      }
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        typeof Notification === "undefined"
      ) {
        if (alive) setState("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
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
      if (typeof Notification === "undefined") {
        setState("unsupported");
        return;
      }
      if (isInAppBrowser()) {
        setState("inapp");
        return;
      }

      let permission = Notification.permission;
      if (permission === "default") {
        try {
          permission = await withTimeout(
            Notification.requestPermission(),
            15000,
            "permission"
          );
        } catch {
          // 권한 창이 뜨지 않고 멈춘 경우 — 사용자가 직접 켜야 한다
          setState("blocked");
          setNote(
            "브라우저가 알림 권한 창을 띄우지 않았어요. 주소창 왼쪽 설정에서 알림을 ‘허용’으로 바꾼 뒤 다시 눌러 주세요."
          );
          return;
        }
      }
      if (permission === "denied") {
        setState("denied");
        return;
      }
      if (permission !== "granted") {
        setState("blocked");
        setNote(
          "알림 권한이 아직 허용되지 않았어요. 주소창 왼쪽 설정에서 알림을 ‘허용’으로 바꾼 뒤 다시 눌러 주세요."
        );
        return;
      }

      let publicKey = VAPID_PUBLIC_KEY;
      if (!publicKey) {
        try {
          const res = await fetch("/api/push/subscribe", { cache: "no-store" });
          const info = await res.json();
          publicKey = typeof info?.publicKey === "string" ? normalizeKey(info.publicKey) : "";
        } catch {
          publicKey = "";
        }
      }
      if (!publicKey) {
        setState("error");
        setNote("알림 설정이 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.");
        return;
      }

      let registration: ServiceWorkerRegistration;
      try {
        await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        registration = await withTimeout(navigator.serviceWorker.ready, 12000, "sw-ready");
      } catch {
        setState("error");
        setNote("알림 서비스가 준비되지 않았어요. 페이지를 새로고침한 뒤 다시 시도해 주세요.");
        return;
      }

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        try {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
          });
        } catch (error) {
          setState("error");
          setNote(subscribeErrorNote(error));
          return;
        }
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
      if (!res.ok) {
        setState("error");
        setNote(
          `알림 구독을 저장하지 못했어요 (${res.status}). 잠시 후 다시 시도해 주세요.`
        );
        return;
      }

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

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText("https://splash-2026-woad.vercel.app/");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setNote("주소를 직접 복사해 주세요: splash-2026-woad.vercel.app");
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

  if (state === "inapp") {
    return (
      <div className="rounded-[22px] bg-white/[0.04] border border-white/10 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-white/[0.06] border border-white/15 flex items-center justify-center text-zinc-300 shrink-0">
          <Smartphone className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-black text-white">
            앱 안 브라우저에서는 알림을 켤 수 없어요
          </p>
          <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">
            카톡·인스타로 열었다면 Chrome이나 삼성 인터넷에서 같은 주소를 열어 주세요.
          </p>
        </div>
        <button
          type="button"
          onClick={copyLink}
          className="shrink-0 px-3 py-2 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-black text-white active:scale-95 transition-all"
        >
          {copied ? "복사됨" : "주소 복사"}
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
  const headline = state === "blocked" ? "알림 권한을 켜 주세요" : "쪽지 알림 켜기";

  return (
    <div className="rounded-[22px] bg-gradient-to-r from-[#1EC8FF]/14 via-[#2563EB]/10 to-[#14141A] border border-[#1EC8FF]/35 p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-2xl bg-[#1EC8FF]/18 border border-[#1EC8FF]/45 flex items-center justify-center text-[#1EC8FF] shrink-0">
        <Bell className="w-5 h-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs sm:text-sm font-black text-white">{headline}</p>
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
