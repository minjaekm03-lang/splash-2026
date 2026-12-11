"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell, BellRing, BellOff, Loader2, RefreshCw, Share, Smartphone } from "lucide-react";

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

/**
 * 어느 단계에서 멈췄는지 바로 알 수 있게 단계마다 코드와 시간 제한을 둔다.
 * (설치된 앱에서 권한 팝업이 안 뜨거나 구독 생성 응답이 오지 않아도 "켜는 중"에 갇히지 않게)
 */
const STAGES = {
  permission: { code: "E1", label: "알림 권한", timeout: 10000 },
  key: { code: "E2", label: "알림 설정 확인", timeout: 8000 },
  register: { code: "E3", label: "알림 서비스 등록", timeout: 10000 },
  ready: { code: "E4", label: "알림 서비스 준비", timeout: 10000 },
  getSubscription: { code: "E5", label: "기존 구독 확인", timeout: 8000 },
  subscribe: { code: "E6", label: "구독 생성", timeout: 10000 },
  save: { code: "E7", label: "서버 저장", timeout: 10000 },
} as const;

type StageKey = keyof typeof STAGES;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      const error = new Error(`${label} timeout`);
      error.name = "TimeoutError";
      reject(error);
    }, ms);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/** 응답이 영영 오지 않아도 fetch가 매달리지 않게 */
async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  ms: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      const timeoutError = new Error("fetch timeout");
      timeoutError.name = "TimeoutError";
      throw timeoutError;
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

function isTimeoutError(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && (error as { name?: unknown }).name === "TimeoutError"
  );
}

function stageTag(stage: StageKey, error: unknown): string {
  const { code, label } = STAGES[stage];
  return `[${code} ${label} ${isTimeoutError(error) ? "시간 초과" : "실패"}]`;
}

function errorName(error: unknown): string {
  if (error && typeof error === "object" && "name" in error) {
    return String((error as { name?: unknown }).name);
  }
  return "";
}

/**
 * 권한을 켜는 곳이 브라우저 탭인지, 홈 화면에 설치한 앱인지에 따라 안내가 다르다.
 * 설치된 앱에는 주소창이 없어서 "주소창 왼쪽 설정" 안내가 통하지 않는다.
 */
function permissionGuide(kind: "blocked" | "denied"): string {
  const standalone = isStandaloneApp();

  if (standalone && isIosDevice()) {
    return kind === "denied"
      ? "폰 설정에서 SPLASH 알림이 꺼져 있어요. 설정 앱 → 알림 → SPLASH → 알림 허용을 켜 주세요."
      : "설치된 앱에서 알림 팝업이 열리지 않았어요. 설정 앱 → 알림 → SPLASH → 알림 허용을 켠 뒤 다시 눌러 주세요.";
  }

  if (standalone) {
    return kind === "denied"
      ? "폰 설정에서 SPLASH(또는 브라우저) 알림이 꺼져 있어요. SPLASH 아이콘 길게 누르기 → 앱 정보(ⓘ) → 알림에서 허용해 주세요."
      : "설치된 앱에서 알림 팝업이 열리지 않았어요. 홈 화면의 SPLASH 아이콘을 길게 눌러 앱 정보(ⓘ) → 알림을 허용한 뒤 다시 눌러 주세요.";
  }

  return kind === "denied"
    ? "알림 권한이 아직 허용되지 않았어요. 주소창 왼쪽 설정에서 알림을 ‘허용’으로 바꾼 뒤 다시 눌러 주세요."
    : "브라우저가 알림 권한 창을 띄우지 않았어요. 주소창 왼쪽 설정에서 알림을 ‘허용’으로 바꾼 뒤 다시 눌러 주세요.";
}

function subscribeErrorNote(error: unknown): string {
  const name = errorName(error);
  const message = error instanceof Error ? error.message : "";
  const standalone = isStandaloneApp();

  if (name === "NotAllowedError") {
    return standalone
      ? "홈 화면의 SPLASH 아이콘을 길게 눌러 앱 정보(ⓘ) → 알림을 허용한 뒤 다시 눌러 주세요."
      : "폰 설정에서 브라우저 알림이 막혀 있어요. 설정 → 알림에서 이 브라우저를 허용해 주세요.";
  }
  if (name === "TimeoutError") {
    return "구독 생성 응답이 오지 않았어요. ‘알림 연결 초기화’를 눌러 새로 잡아 보세요.";
  }
  if (name === "AbortError" || /push service/i.test(message)) {
    return "폰이 구글 푸시 서버에 연결하지 못했어요. 인터넷을 확인하고 잠시 후 다시 눌러 주세요.";
  }
  if (name === "InvalidAccessError" || name === "InvalidStateError") {
    return "알림 키 설정이 올바르지 않아요. ‘알림 연결 초기화’를 눌러 새로 잡아 보세요.";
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
  const [detail, setDetail] = useState("");
  const [copied, setCopied] = useState(false);

  const aliveRef = useRef(true);
  const runRef = useRef(0);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  // 켜져 있으면 서버 저장소도 최신 상태로 맞춰 둔다 (endpoint가 바뀐 경우 대비)
  const syncSubscription = useCallback(async (subscription: PushSubscription) => {
    try {
      await fetchWithTimeout(
        "/api/push/subscribe",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: subscription.toJSON() }),
        },
        8000
      );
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
        let registration = await withTimeout(
          navigator.serviceWorker.register("/sw.js", { scope: "/" }),
          8000,
          "register"
        );
        if (!registration.active) {
          registration = await withTimeout(navigator.serviceWorker.ready, 8000, "ready");
        }
        const existing = await withTimeout(
          registration.pushManager.getSubscription(),
          8000,
          "getSubscription"
        );
        if (!alive) return;
        if (existing) {
          setState("on");
          void syncSubscription(existing);
        } else {
          setState("off");
        }
      } catch {
        // 확인이 늦어져도 '불러오는 중'에 갇히지 않고 꺼진 상태로 보여 준다
        if (alive) setState("off");
      }
    };

    void detect();
    return () => {
      alive = false;
    };
  }, [syncSubscription]);

  /** 알림 켜기 — 모든 단계에 시간 제한을 두고, 실패한 단계를 문구에 남긴다 */
  const startEnable = useCallback(async () => {
    const run = ++runRef.current;
    const current = () => run === runRef.current && aliveRef.current;

    setNote("");
    setDetail("");
    setState("working");

    let finished = false;
    const finish = (next: PushState, message = "", extra = "") => {
      if (finished) return;
      finished = true;
      if (!current()) return;
      setState(next);
      setNote(message);
      setDetail(extra);
    };
    const progress = (message: string) => {
      if (current()) setNote(message);
    };
    const envDetail = (error?: unknown) => {
      const parts = [
        `권한 ${Notification.permission}`,
        isStandaloneApp() ? "설치형 앱" : "브라우저 탭",
      ];
      const name = errorName(error);
      if (name && name !== "TimeoutError") parts.push(name);
      return parts.join(" · ");
    };

    try {
      if (typeof Notification === "undefined") {
        finish("unsupported");
        return;
      }
      if (isInAppBrowser()) {
        finish("inapp");
        return;
      }

      // 1단계 — 알림 권한 (설치된 앱에서는 이 팝업이 안 뜨고 멈출 수 있다)
      let permission = Notification.permission;
      if (permission === "default") {
        progress("알림 권한을 확인하는 중…");
        try {
          permission = await withTimeout(
            Notification.requestPermission(),
            STAGES.permission.timeout,
            "permission"
          );
        } catch (error) {
          finish("blocked", `${stageTag("permission", error)} ${permissionGuide("blocked")}`, envDetail(error));
          return;
        }
      }
      if (!current()) return;
      if (permission === "denied" || Notification.permission === "denied") {
        finish("denied", permissionGuide("denied"), envDetail());
        return;
      }
      if (permission !== "granted") {
        finish("blocked", permissionGuide("blocked"), envDetail());
        return;
      }

      // 2단계 — 서버가 쓰는 알림 공개키
      let publicKey = VAPID_PUBLIC_KEY;
      if (!publicKey) {
        progress("알림 설정을 확인하는 중…");
        try {
          const res = await fetchWithTimeout(
            "/api/push/subscribe",
            { cache: "no-store" },
            STAGES.key.timeout
          );
          const info = await res.json();
          publicKey = typeof info?.publicKey === "string" ? normalizeKey(info.publicKey) : "";
        } catch (error) {
          finish(
            "error",
            `${stageTag("key", error)} 알림 설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.`,
            envDetail(error)
          );
          return;
        }
      }
      if (!current()) return;
      if (!publicKey) {
        finish("error", "[E2 알림 설정 없음] 알림 설정이 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.");
        return;
      }

      // 3단계 — 서비스 워커 등록·준비
      progress("알림 서비스를 등록하는 중…");
      let registration: ServiceWorkerRegistration;
      try {
        registration = await withTimeout(
          navigator.serviceWorker.register("/sw.js", { scope: "/" }),
          STAGES.register.timeout,
          "register"
        );
      } catch (error) {
        finish(
          "error",
          `${stageTag("register", error)} 알림 서비스 등록에 실패했어요. 앱을 완전히 닫았다 다시 열어 주세요.`,
          envDetail(error)
        );
        return;
      }

      if (!current()) return;
      if (!registration.active) {
        progress("알림 서비스를 준비하는 중…");
        try {
          registration = await withTimeout(
            navigator.serviceWorker.ready,
            STAGES.ready.timeout,
            "ready"
          );
        } catch (error) {
          finish(
            "error",
            `${stageTag("ready", error)} 알림 서비스가 준비되지 않았어요. 앱을 완전히 닫았다 다시 열어 주세요.`,
            envDetail(error)
          );
          return;
        }
      }

      // 4단계 — 기존 구독 확인 / 새 구독 생성
      progress("기존 알림 구독을 확인하는 중…");
      let subscription: PushSubscription | null = null;
      try {
        subscription = await withTimeout(
          registration.pushManager.getSubscription(),
          STAGES.getSubscription.timeout,
          "getSubscription"
        );
      } catch (error) {
        finish(
          "error",
          `${stageTag("getSubscription", error)} 이 폰의 알림 구독을 확인하지 못했어요. ‘알림 연결 초기화’를 눌러 새로 잡아 주세요.`,
          envDetail(error)
        );
        return;
      }

      if (!current()) return;
      if (!subscription) {
        progress("새 알림 구독을 만드는 중…");
        let applicationServerKey: Uint8Array;
        try {
          applicationServerKey = urlBase64ToUint8Array(publicKey);
        } catch (error) {
          finish("error", "[E2 알림 설정 형식 오류] 알림 키가 올바르지 않아요. 알림 연결 초기화를 눌러 보세요.", envDetail(error));
          return;
        }
        try {
          subscription = await withTimeout(
            registration.pushManager.subscribe({
              userVisibleOnly: true,
              applicationServerKey: applicationServerKey as BufferSource,
            }),
            STAGES.subscribe.timeout,
            "subscribe"
          );
        } catch (error) {
          finish(
            "error",
            `${stageTag("subscribe", error)} ${subscribeErrorNote(error)}`,
            envDetail(error)
          );
          return;
        }
      }

      // 5단계 — 서버 저장
      if (!current()) return;
      progress("알림 구독을 저장하는 중…");
      try {
        const res = await fetchWithTimeout(
          "/api/push/subscribe",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ subscription: subscription.toJSON() }),
          },
          STAGES.save.timeout
        );
        if (!res.ok) {
          const hint =
            res.status === 401
              ? "로그인이 풀렸어요. 새로고침해 다시 로그인한 뒤 눌러 주세요."
              : "잠시 후 다시 시도해 주세요.";
          finish("error", `[E7 서버 저장 실패 (${res.status})] ${hint}`, `HTTP ${res.status}`);
          return;
        }
      } catch (error) {
        finish(
          "error",
          `${stageTag("save", error)} 서버에 알림 구독을 저장하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.`,
          envDetail(error)
        );
        return;
      }

      finish("on");
    } catch (error) {
      finish("error", "[E0 알 수 없는 오류] 알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.", envDetail(error));
    } finally {
      // 어떤 예외로 빠져나가도 "켜는 중"에는 남지 않는다
      if (!finished && current()) {
        finished = true;
        setState("error");
        setNote("[E0 알 수 없는 오류] 알림을 켜지 못했어요. 잠시 후 다시 시도해 주세요.");
        setDetail(envDetail());
      }
    }
  }, []);

  /** 꼬인 구독·서비스 워커를 버리고 새로 잡는다 (계속 실패할 때 쓰는 복구 버튼) */
  const hardReset = useCallback(async () => {
    const run = ++runRef.current;
    const current = () => run === runRef.current && aliveRef.current;

    setNote("알림 연결을 초기화하는 중…");
    setDetail("");
    setState("working");

    try {
      const registration =
        (await withTimeout(
          navigator.serviceWorker.getRegistration("/").then((found) => found ?? null),
          6000,
          "getRegistration"
        ).catch(() => null)) ?? null;

      const existing = registration
        ? await withTimeout(
            registration.pushManager.getSubscription(),
            6000,
            "getSubscription"
          ).catch(() => null)
        : null;

      if (existing) {
        await withTimeout(existing.unsubscribe().then(() => undefined), 6000, "unsubscribe").catch(
          () => undefined
        );
      }
      if (registration) {
        await withTimeout(registration.unregister().then(() => undefined), 6000, "unregister").catch(
          () => undefined
        );
      }
    } catch {
      // 아래에서 새로 등록을 시도한다
    }

    if (!current()) return;
    setState("off");
    setNote("알림 연결을 초기화했어요. 다시 켜 보는 중…");
    window.setTimeout(() => {
      if (aliveRef.current && run === runRef.current) void startEnable();
    }, 350);
  }, [startEnable]);

  // 권한 안내를 띄운 뒤 설정에서 알림을 허용하고 돌아오면, 다시 누르지 않아도 이어서 켠다
  useEffect(() => {
    if (state !== "blocked" && state !== "denied") return;
    if (typeof Notification === "undefined") return;

    let stopped = false;
    const check = () => {
      if (stopped) return;
      if (Notification.permission !== "granted") return;
      stopped = true;
      void startEnable();
    };

    check();
    const timer = window.setInterval(check, 1500);
    document.addEventListener("visibilitychange", check);
    const giveUp = window.setTimeout(() => {
      stopped = true;
      window.clearInterval(timer);
    }, 1000 * 60 * 5);

    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.clearTimeout(giveUp);
      document.removeEventListener("visibilitychange", check);
    };
  }, [state, startEnable]);

  const disable = useCallback(async () => {
    setNote("");
    setState("working");
    try {
      const registration = await withTimeout(
        navigator.serviceWorker.getRegistration("/").then((found) => found ?? null),
        8000,
        "getRegistration"
      ).catch(() => null);
      const subscription = registration
        ? await withTimeout(registration.pushManager.getSubscription(), 8000, "getSubscription").catch(
            () => null
          )
        : null;
      if (subscription) {
        try {
          await fetchWithTimeout(
            "/api/push/subscribe",
            {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ endpoint: subscription.endpoint }),
            },
            8000
          );
        } catch {
          // 서버 정리가 실패해도 브라우저 구독은 해제한다
        }
        await withTimeout(subscription.unsubscribe().then(() => undefined), 8000, "unsubscribe").catch(
          () => undefined
        );
      }
      setState("off");
    } catch {
      setState("error");
      setNote("[E8 끄기 실패] 알림을 끄지 못했어요. 잠시 후 다시 시도해 주세요.");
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
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-black text-white">알림이 꺼져 있어요</p>
          <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">
            {note || permissionGuide("denied")}
          </p>
          {detail ? (
            <p className="text-[10px] font-mono text-zinc-600 mt-1">{detail}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={startEnable}
          className="shrink-0 px-3 py-2 rounded-full bg-white/[0.08] border border-white/15 text-[11px] font-black text-white active:scale-95 transition-all"
        >
          다시 확인
        </button>
      </div>
    );
  }

  const busy = state === "working";
  const headline = state === "blocked" ? "알림 권한을 켜 주세요" : "쪽지 알림 켜기";

  return (
    <div className="space-y-1.5">
      <div className="rounded-[22px] bg-gradient-to-r from-[#1EC8FF]/14 via-[#2563EB]/10 to-[#14141A] border border-[#1EC8FF]/35 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-[#1EC8FF]/18 border border-[#1EC8FF]/45 flex items-center justify-center text-[#1EC8FF] shrink-0">
          <Bell className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-black text-white">{headline}</p>
          <p className="text-[11px] text-zinc-400 leading-relaxed mt-0.5">
            {note || "앱을 꺼둬도 새 쪽지가 오면 폰이 알려드려요."}
          </p>
          {detail ? <p className="text-[10px] font-mono text-zinc-600 mt-1">{detail}</p> : null}
        </div>
        <button
          type="button"
          onClick={startEnable}
          disabled={busy}
          className="shrink-0 px-3.5 py-2 rounded-full bg-[#1EC8FF] text-black text-[11px] sm:text-xs font-black active:scale-95 disabled:opacity-60 transition-all flex items-center gap-1.5"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Bell className="w-3.5 h-3.5" />}
          {busy ? "켜는 중" : state === "blocked" || state === "error" ? "다시 시도" : "알림 켜기"}
        </button>
      </div>

      {state === "error" ? (
        <button
          type="button"
          onClick={hardReset}
          className="w-full flex items-center justify-center gap-1 py-1 text-[10px] font-bold text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <RefreshCw className="w-3 h-3" />
          계속 안 되면 알림 연결 초기화
        </button>
      ) : null}
    </div>
  );
}
