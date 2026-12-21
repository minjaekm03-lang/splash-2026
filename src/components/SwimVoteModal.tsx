"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, ChevronRight, Copy, RotateCcw, X } from "lucide-react";
import { ADMIN_NAME } from "@/lib/constants";
import {
  SWIM_CHOICE_LABEL,
  buildSwimNudgeMessage,
  isUnvoted,
  normalizeSwimVoteFlags,
  normalizeSwimVotes,
  type SwimVoteChoice,
  type SwimVoteResponse,
  type SwimWeekendInfo,
} from "@/lib/swimVote";
import type { SwimPushTestKind } from "@/lib/swimPush";

const CHOICES: SwimVoteChoice[] = ["sat", "sun", "absent"];

/** 모든 웹 푸시 단계는 10초 안에 끝나야 한다 (영원히 멈추는 버튼 방지) */
const PUSH_STEP_TIMEOUT_MS = 10_000;
const PUSH_GUIDE =
  "브라우저(크롬)에서 사이트 열고 알림 허용 후 다시 열어 주세요.";

type NavigatorWithBadge = Navigator & {
  setAppBadge?: (contents?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

interface SwimPushInfo {
  vapidConfigured: boolean;
  publicKey: string | null;
  deviceCount: number;
  endpoints: string[];
}

type PushBusy = "" | "load" | "on" | "off" | "open" | "closing";

type PushPermissionState = NotificationPermission | "unsupported";

function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} 시간 초과`)),
      PUSH_STEP_TIMEOUT_MS
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PUSH_STEP_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const normalized = base64String.trim().replace(/\s+/g, "");
  const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
  const base64 = (normalized + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const output = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    output[i] = rawData.charCodeAt(i);
  }
  return output;
}

function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    if (err.name === "AbortError") {
      return "응답이 없어요. 잠시 뒤 다시 시도해 주세요.";
    }
    if (err.message) return err.message;
  }
  return fallback;
}

const RUBIK_STACK =
  'var(--font-poster), "Rubik", "Pretendard Variable", sans-serif';

/** `12/26` + `12/27` → `12/26-27` (달이 다르면 `12/31-01/01`) */
function weekendTitle(w: SwimWeekendInfo): string {
  const [satM, satD] = w.satShort.split("/");
  const [sunM, sunD] = w.sunShort.split("/");
  const range =
    satM === sunM ? `${satM}/${satD}-${sunD}` : `${satM}/${satD}-${sunM}/${sunD}`;
  return `${range} 수영`;
}

/** `12/26` + `12/27` → `12월 26일 토 · 27일 일` (달이 다르면 `12월 31일 토 · 1월 1일 일`) */
function weekendLong(w: SwimWeekendInfo): string {
  const [satM, satD] = w.satShort.split("/").map((v) => parseInt(v, 10));
  const [sunM, sunD] = w.sunShort.split("/").map((v) => parseInt(v, 10));
  if (satM === sunM) {
    return `${satM}월 ${satD}일 토 · ${sunD}일 일`;
  }
  return `${satM}월 ${satD}일 토 · ${sunM}월 ${sunD}일 일`;
}

/**
 * 홈 카드 — 김민재 님 홈의 `운영 현황` 아래에만 나오는 시그니처 카드.
 * 시안 3 (`SPLASH 웨이브 히어로`): 대각선 시안 그라디언트 + 은은한 웨이브 라인.
 * 왼쪽에 `— SPLASH` + `12/26-27 수영`, 오른쪽에 `토 n · 일 n ›` 글래스 필 + 본인 선택 상태.
 * (앱 루트 폰트가 14.5px이라 치수는 rem 유틸 대신 px 값으로 시안 그대로 옮긴다.)
 */
export function SwimVoteHomeCard({
  data,
  onOpen,
}: {
  data: SwimVoteResponse | null;
  onOpen: () => void;
}) {
  const normalizedVotes = useMemo(
    () => (data ? normalizeSwimVotes(data.votes, data.members) : {}),
    [data]
  );
  const myVote = data
    ? normalizeSwimVoteFlags(normalizedVotes[ADMIN_NAME])
    : null;

  // 본인(김민재 님) 현재 선택 상태 — 이 카드는 김민재 님 홈에만 보인다
  const status = data
    ? myVote?.absent
      ? { text: "불참", color: "rgba(255,179,160,.95)", dot: "#FF8A6B", glow: "0 0 8px rgba(255,138,107,.7)" }
      : myVote?.sat && myVote?.sun
        ? { text: "토·일 참여", color: "#A6ECFF", dot: "#7CEBFF", glow: "0 0 8px rgba(30,200,255,.95)" }
        : myVote?.sat
          ? { text: "토 참여", color: "#A6ECFF", dot: "#7CEBFF", glow: "0 0 8px rgba(30,200,255,.95)" }
          : myVote?.sun
            ? { text: "일 참여", color: "#A6ECFF", dot: "#7CEBFF", glow: "0 0 8px rgba(30,200,255,.95)" }
            : { text: "미투표", color: "rgba(255,255,255,.48)", dot: "#5B6270", glow: "none" }
    : { text: "불러오는 중", color: "rgba(255,255,255,.48)", dot: "#5B6270", glow: "none" };

  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="swim-vote-card"
      aria-haspopup="dialog"
      aria-label="주말 수영 투표 열기"
      className="relative w-full overflow-hidden text-left rounded-[24px] border border-[#7CEBFF]/30 pl-[18px] pr-[16px] py-[17px] flex items-center gap-[10px] transition-all hover:brightness-110 active:scale-[0.99]"
      style={{
        background:
          "linear-gradient(135deg, rgba(30,200,255,.34) 0%, rgba(30,170,255,.17) 30%, rgba(12,40,64,.55) 58%, rgba(8,16,28,.95) 100%)",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,.2), 0 20px 44px -22px rgba(0,0,0,.9), 0 14px 38px -22px rgba(30,200,255,.6)",
      }}
    >
      {/* 은은한 웨이브 라인 */}
      <svg
        aria-hidden="true"
        className="absolute right-[-14px] top-[-10px] w-[210px] h-[120px] opacity-55 pointer-events-none"
        viewBox="0 0 210 120"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M-10 62 C 30 38, 58 84, 98 60 S 158 34, 220 62"
          stroke="rgba(140,235,255,.32)"
          strokeWidth="1.2"
        />
        <path
          d="M-10 82 C 34 58, 62 102, 104 80 S 164 56, 220 82"
          stroke="rgba(140,235,255,.2)"
          strokeWidth="1.2"
        />
        <path
          d="M-10 102 C 30 82, 66 118, 110 98 S 170 78, 220 102"
          stroke="rgba(140,235,255,.12)"
          strokeWidth="1.2"
        />
      </svg>

      <div className="relative flex-1 min-w-0">
        <div
          className="flex items-center gap-[6px] leading-none"
          style={{
            fontFamily: RUBIK_STACK,
            fontWeight: 800,
            fontSize: "9.5px",
            letterSpacing: "0.22em",
            color: "rgba(170,238,255,.82)",
          }}
        >
          <i
            aria-hidden="true"
            className="block w-[14px] h-px rounded-[1px]"
            style={{ background: "rgba(170,238,255,.55)" }}
          />
          SPLASH
        </div>
        <div
          className="mt-[7px] text-[17px] font-extrabold tracking-[-0.02em] text-white leading-[1.2] tabular-nums"
          style={{ textShadow: "0 2px 14px rgba(4,24,38,.6)" }}
        >
          {data ? weekendTitle(data.weekend) : "주말 수영"}
        </div>
      </div>

      <div className="relative flex-none flex flex-col items-end gap-[8px]">
        <div
          data-testid="swim-vote-summary"
          className="inline-flex items-center gap-[5px] whitespace-nowrap py-[7px] px-[11px] rounded-full text-[11.5px] font-bold text-[#E4FAFF] tabular-nums tracking-[0.01em]"
          style={{
            background: "rgba(4,16,26,.5)",
            border: "1px solid rgba(124,235,255,.4)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,.16), 0 6px 16px -8px rgba(0,10,18,.8)",
          }}
        >
          {data ? `토 ${data.summary.sat} · 일 ${data.summary.sun}` : "토 – · 일 –"}
          <ChevronRight
            aria-hidden="true"
            className="w-[12px] h-[12px] text-white/55 ml-px"
            strokeWidth={2.4}
          />
        </div>
        <div
          data-testid="swim-vote-status"
          className="flex items-center gap-[5px] text-[11.5px] font-semibold leading-none tracking-[-0.005em]"
          style={{ color: status.color }}
        >
          <i
            aria-hidden="true"
            className="block w-[5px] h-[5px] rounded-full"
            style={{ background: status.dot, boxShadow: status.glow }}
          />
          {status.text}
        </div>
      </div>
    </button>
  );
}

/**
 * 주말 수영 투표 팝업 — 김민재 님 전용.
 * 시안 3 (`SPLASH 웨이브 히어로`): 방사형 시안/블루 광원 히어로 + 세로형 선택 카드 3장
 * + 도트 1단 참여 현황 리스트 + 하단 액션 바(카톡 독려 문구 복사 · 테스트 ⌄).
 * 배경 클릭·X·ESC·뒤로 가기(홈 화면 history)로 닫힌다.
 */
export function SwimVoteModal({
  open,
  onClose,
  currentUserName,
  data,
  loading,
  error,
  onToggle,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  currentUserName: string;
  data: SwimVoteResponse | null;
  loading: boolean;
  error: string;
  onToggle: (member: string, choice: SwimVoteChoice) => void | Promise<void>;
  onReset: () => void | Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [testOpen, setTestOpen] = useState(false);

  // ---- 웹 푸시 알림 테스트 (김민재 님 전용) ----
  const [pushSupported, setPushSupported] = useState(true);
  const [pushPermission, setPushPermission] =
    useState<PushPermissionState>("default");
  const [badgeSupported, setBadgeSupported] = useState(false);
  const [pushInfo, setPushInfo] = useState<SwimPushInfo | null>(null);
  const [pushBusy, setPushBusy] = useState<PushBusy>("");
  const [pushMessage, setPushMessage] = useState<{
    tone: "ok" | "error";
    text: string;
  } | null>(null);
  const [thisDeviceEndpoint, setThisDeviceEndpoint] = useState<string | null>(
    null
  );

  // 복사 피드백을 정리하고 팝업을 닫는다 (X·배경 클릭·ESC 공통)
  const handleClose = useCallback(() => {
    setCopied(false);
    setCopyError("");
    setTestOpen(false);
    setPushMessage(null);
    setPushBusy("");
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    onClose();
  }, [onClose]);

  // 어떤 경로로 닫혀도(뒤로 가기 포함) 다음에 열 때 테스트 패널은 접힌 기본 상태로
  useEffect(() => {
    if (!open) {
      setTestOpen(false);
      setCopied(false);
      setCopyError("");
      setPushMessage(null);
      setPushBusy("");
    }
  }, [open]);

  // 브라우저 지원 여부·권한 상태 확인
  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setPushSupported(supported);
    setPushPermission(supported ? Notification.permission : "unsupported");
    const nav = navigator as NavigatorWithBadge;
    setBadgeSupported(
      typeof nav.setAppBadge === "function" ||
        typeof nav.clearAppBadge === "function"
    );
  }, []);

  // ESC로 닫기
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, handleClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const normalizedVotes = useMemo(
    () => (data ? normalizeSwimVotes(data.votes, data.members) : {}),
    [data]
  );

  const myVote = data
    ? normalizeSwimVoteFlags(normalizedVotes[currentUserName])
    : { sat: false, sun: false, absent: false };

  const groups = useMemo(() => {
    if (!data) return [];
    const names = data.members;
    return [
      {
        key: "sat" as const,
        label: "토",
        dot: "#1EC8FF",
        glow: "0 0 8px rgba(30,200,255,.75)",
        names: names.filter((n) => normalizedVotes[n]?.sat),
      },
      {
        key: "sun" as const,
        label: "일",
        dot: "#6FB6FF",
        glow: "0 0 8px rgba(111,182,255,.6)",
        names: names.filter((n) => normalizedVotes[n]?.sun),
      },
      {
        key: "absent" as const,
        label: "불참",
        dot: "#FF8A6B",
        glow: "0 0 8px rgba(255,138,107,.55)",
        names: names.filter((n) => normalizedVotes[n]?.absent),
      },
      {
        key: "unvoted" as const,
        label: "미투표",
        dot: "#5B6270",
        glow: "none",
        names: names.filter((n) => isUnvoted(normalizedVotes[n])),
      },
    ];
  }, [data, normalizedVotes]);

  const nudgeMessage = useMemo(
    () =>
      data
        ? buildSwimNudgeMessage(data.weekend, normalizedVotes, data.members)
        : null,
    [data, normalizedVotes]
  );

  const otherMembers = useMemo(
    () => (data ? data.members.filter((n) => n !== currentUserName) : []),
    [data, currentUserName]
  );

  const handleCopy = useCallback(async () => {
    if (!nudgeMessage) return;
    setCopyError("");
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(nudgeMessage);
      } else {
        const ta = document.createElement("textarea");
        ta.value = nudgeMessage;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("copy failed");
      }
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2400);
    } catch {
      setCopyError("복사하지 못했어요. 문구를 길게 눌러 직접 복사해 주세요.");
    }
  }, [nudgeMessage]);

  const handleReset = useCallback(() => {
    if (
      !window.confirm(
        "이번 주말 수영 투표 테스트 데이터를 모두 지울까요? (김민재님 투표 포함)"
      )
    ) {
      return;
    }
    void onReset();
  }, [onReset]);

  // ---- 웹 푸시 알림 테스트 액션 ----
  const myVoted = data ? !isUnvoted(myVote) : false;
  const thisDeviceOn = Boolean(
    thisDeviceEndpoint && pushInfo?.endpoints.includes(thisDeviceEndpoint)
  );
  const deviceCount = pushInfo?.deviceCount ?? 0;
  const canSendTest =
    pushSupported &&
    Boolean(pushInfo?.vapidConfigured) &&
    deviceCount > 0 &&
    !pushBusy;

  const pushStatusText = !pushSupported
    ? "미지원 환경"
    : pushPermission === "denied"
      ? "권한 차단됨"
      : thisDeviceOn
        ? `알림 켜짐 (기기 ${deviceCount}대)`
        : pushInfo
          ? "미연결"
          : "확인 중";

  const refreshPushInfo = useCallback(async (): Promise<SwimPushInfo | null> => {
    try {
      const res = await fetchWithTimeout("/api/swim-vote/push", {
        method: "GET",
        cache: "no-store",
      });
      const json = (await res.json().catch(() => null)) as
        | SwimPushInfo
        | { error?: string }
        | null;
      if (!res.ok || !json || !("deviceCount" in json)) {
        throw new Error(
          (json && "error" in json && json.error) ||
            "알림 상태를 불러오지 못했어요."
        );
      }
      setPushInfo(json as SwimPushInfo);
      return json as SwimPushInfo;
    } catch (e) {
      setPushMessage({
        tone: "error",
        text: errorMessage(e, "알림 상태를 불러오지 못했어요."),
      });
      return null;
    }
  }, []);

  const readLocalPushEndpoint = useCallback(async (): Promise<string | null> => {
    if (
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      return null;
    }
    try {
      const reg = await withTimeout(
        navigator.serviceWorker.getRegistration("/"),
        "서비스 워커 확인"
      );
      if (!reg) return null;
      const sub = await withTimeout(
        reg.pushManager.getSubscription(),
        "알림 구독 확인"
      );
      return sub?.endpoint ?? null;
    } catch {
      return null;
    }
  }, []);

  // `테스트 ⌄`를 펼치면 푸시 상태를 읽는다
  useEffect(() => {
    if (!testOpen) return;
    let cancelled = false;
    setPushPermission(
      "Notification" in window ? Notification.permission : "unsupported"
    );
    void (async () => {
      const info = await refreshPushInfo();
      const endpoint = await readLocalPushEndpoint();
      if (!cancelled) {
        setThisDeviceEndpoint(endpoint);
        if (info) setPushMessage(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [testOpen, refreshPushInfo, readLocalPushEndpoint]);

  // 앱 아이콘 배지 — 미투표 + 알림 켜짐이면 1, 투표를 마치면 지운다 (미지원 브라우저는 조용히 넘어감)
  useEffect(() => {
    if (!data) return;
    const nav = navigator as NavigatorWithBadge;
    try {
      if (myVoted) {
        if (typeof nav.clearAppBadge === "function") {
          void nav.clearAppBadge().catch(() => {});
        }
        return;
      }
      if (thisDeviceOn && typeof nav.setAppBadge === "function") {
        void nav.setAppBadge(1).catch(() => {});
      }
    } catch {
      /* ignore */
    }
  }, [data, myVoted, thisDeviceOn]);

  const handlePushOn = useCallback(async () => {
    if (pushBusy || !pushSupported) return;
    setPushMessage(null);
    setPushBusy("on");
    try {
      if (!window.isSecureContext) {
        throw new Error("HTTPS 주소에서만 알림을 켤 수 있어요.");
      }
      const info = await refreshPushInfo();
      if (!info?.vapidConfigured || !info.publicKey) {
        throw new Error("푸시 발송 키가 아직 준비되지 않았어요.");
      }

      // 1) 서비스 워커 등록 (10초 제한)
      let reg: ServiceWorkerRegistration;
      try {
        await withTimeout(
          navigator.serviceWorker.register("/sw.js"),
          "서비스 워커 등록"
        );
        reg = await withTimeout(
          navigator.serviceWorker.ready,
          "서비스 워커 준비"
        );
      } catch {
        throw new Error(
          `서비스 워커를 준비하지 못했어요. ${PUSH_GUIDE}`
        );
      }

      // 2) 알림 권한 (설치형 앱에서 창이 막혀 무한 대기하는 경우를 10초에 끊는다)
      let perm: NotificationPermission = Notification.permission;
      setPushPermission(perm);
      if (perm === "default") {
        try {
          perm = await withTimeout(
            Notification.requestPermission(),
            "알림 권한 요청"
          );
        } catch {
          perm = Notification.permission;
          if (perm !== "granted") {
            throw new Error(
              `알림 권한 창이 뜨지 않았어요. ${PUSH_GUIDE}`
            );
          }
        }
      }
      setPushPermission(perm);
      if (perm === "denied") {
        throw new Error(`알림 권한이 차단되어 있어요. ${PUSH_GUIDE}`);
      }
      if (perm !== "granted") {
        throw new Error(`알림 권한이 허용되지 않았어요. ${PUSH_GUIDE}`);
      }

      // 3) 이 폰 구독 (10초 제한)
      let sub: PushSubscription;
      try {
        sub = await withTimeout(
          reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(info.publicKey),
          }),
          "알림 구독"
        );
      } catch (e) {
        if (e instanceof Error && e.message.includes("시간 초과")) {
          throw new Error(`알림 구독이 응답하지 않아요. ${PUSH_GUIDE}`);
        }
        throw new Error(
          `알림 구독을 만들지 못했어요. ${
            e instanceof Error && e.message ? e.message : PUSH_GUIDE
          }`
        );
      }

      // 4) 서버에 이 폰 구독 저장
      const res = await fetchWithTimeout("/api/swim-vote/push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: sub.toJSON() }),
      });
      const json = (await res.json().catch(() => null)) as
        | SwimPushInfo
        | { error?: string }
        | null;
      if (!res.ok || !json || !("deviceCount" in json)) {
        throw new Error(
          (json && "error" in json && json.error) ||
            "알림을 저장하지 못했어요."
        );
      }
      setPushInfo(json as SwimPushInfo);
      setThisDeviceEndpoint(sub.endpoint);
      setPushPermission(Notification.permission);
      setPushMessage({ tone: "ok", text: "이 폰 알림을 켰어요." });
    } catch (e) {
      setPushMessage({
        tone: "error",
        text: errorMessage(e, `알림을 켜지 못했어요. ${PUSH_GUIDE}`),
      });
    } finally {
      setPushBusy("");
    }
  }, [pushBusy, pushSupported, refreshPushInfo]);

  const handlePushOff = useCallback(async () => {
    if (pushBusy) return;
    setPushMessage(null);
    setPushBusy("off");
    try {
      let endpoint = thisDeviceEndpoint;
      try {
        const reg = await withTimeout(
          navigator.serviceWorker.getRegistration("/"),
          "서비스 워커 확인"
        );
        if (reg) {
          const sub = await withTimeout(
            reg.pushManager.getSubscription(),
            "알림 구독 확인"
          );
          if (sub) {
            endpoint = sub.endpoint;
            await withTimeout(sub.unsubscribe(), "알림 해제");
          }
        }
      } catch {
        // 로컬 해제가 실패해도 서버 구독은 지운다
      }
      if (endpoint) {
        const res = await fetchWithTimeout("/api/swim-vote/push", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint }),
        });
        const json = (await res.json().catch(() => null)) as
          | SwimPushInfo
          | { error?: string }
          | null;
        if (!res.ok || !json || !("deviceCount" in json)) {
          throw new Error(
            (json && "error" in json && json.error) ||
              "알림을 끄지 못했어요."
          );
        }
        setPushInfo(json as SwimPushInfo);
      } else {
        await refreshPushInfo();
      }
      setThisDeviceEndpoint(null);
      setPushMessage({ tone: "ok", text: "이 폰 알림을 껐어요." });
    } catch (e) {
      setPushMessage({
        tone: "error",
        text: errorMessage(e, "알림을 끄지 못했어요."),
      });
    } finally {
      setPushBusy("");
    }
  }, [pushBusy, thisDeviceEndpoint, refreshPushInfo]);

  const handlePushTest = useCallback(
    async (kind: SwimPushTestKind) => {
      if (pushBusy) return;
      setPushMessage(null);
      setPushBusy(kind);
      try {
        const res = await fetchWithTimeout("/api/swim-vote/push/test", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind }),
        });
        const json = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          sent?: number;
          failed?: number;
          removed?: number;
          errors?: string[];
          deviceCount?: number;
        } | null;
        if (!res.ok || !json?.ok) {
          throw new Error(
            json?.error || "테스트 알림을 보내지 못했어요."
          );
        }
        const sent = Number(json.sent || 0);
        const failed = Number(json.failed || 0);
        const removed = Number(json.removed || 0);
        let text = `${sent}대 기기로 보냈어요`;
        if (failed > 0) text += ` · ${failed}대 실패`;
        if (removed > 0) text += ` · 만료 구독 ${removed}대 정리`;
        if (failed > 0 && json.errors?.length) {
          text += ` (${json.errors[0]})`;
        }
        if (typeof json.deviceCount === "number") {
          setPushInfo((prev) =>
            prev ? { ...prev, deviceCount: json.deviceCount as number } : prev
          );
        }
        setPushMessage({ tone: failed > 0 ? "error" : "ok", text });
      } catch (e) {
        setPushMessage({
          tone: "error",
          text: errorMessage(e, "테스트 알림을 보내지 못했어요."),
        });
      } finally {
        setPushBusy("");
      }
    },
    [pushBusy]
  );

  const handleBadgeClear = useCallback(() => {
    const nav = navigator as NavigatorWithBadge;
    try {
      if (typeof nav.clearAppBadge === "function") {
        void nav.clearAppBadge().catch(() => {});
        setPushMessage({ tone: "ok", text: "앱 아이콘 배지를 지웠어요." });
      } else {
        setPushMessage({
          tone: "error",
          text: "이 브라우저는 앱 배지를 지원하지 않아요.",
        });
      }
    } catch {
      setPushMessage({
        tone: "error",
        text: "앱 배지를 지우지 못했어요.",
      });
    }
  }, []);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="swim-vote-modal"
          data-testid="swim-vote-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
          className="fixed inset-0 z-[70] bg-[#04080E]/88 backdrop-blur-md flex items-end sm:items-center justify-center p-[16px]"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="주말 수영 투표"
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden rounded-[28px] bg-[#0A111B] border border-white/[0.085]"
            style={{
              boxShadow:
                "inset 0 1px 0 rgba(255,255,255,.06), 0 40px 80px -30px rgba(0,0,0,.95)",
            }}
          >
            {/* 히어로 헤더 — 방사형 시안/블루 광원 + 미세한 웨이브 라인 */}
            <div
              data-testid="swim-vote-hero"
              className="relative shrink-0 overflow-hidden px-[20px] pt-[22px] pb-[20px] border-b border-white/[0.06]"
              style={{
                background:
                  "radial-gradient(120% 150% at 12% -30%, rgba(30,200,255,.34) 0%, rgba(43,140,255,.16) 38%, transparent 68%), radial-gradient(70% 100% at 96% -10%, rgba(0,229,255,.16), transparent 70%)",
              }}
            >
              <svg
                aria-hidden="true"
                className="absolute left-0 right-0 bottom-[-2px] w-full h-[54px] opacity-[0.42] pointer-events-none"
                viewBox="0 0 358 54"
                fill="none"
                preserveAspectRatio="none"
              >
                <path
                  d="M-10 43 C 50 25, 96 55, 168 43 S 292 27, 370 45"
                  stroke="rgba(160,240,255,.28)"
                  strokeWidth="1.2"
                />
                <path
                  d="M-10 51 C 56 37, 104 60, 178 51 S 300 37, 370 52"
                  stroke="rgba(160,240,255,.15)"
                  strokeWidth="1.2"
                />
              </svg>

              <div className="relative flex items-start justify-between gap-[12px]">
                <div>
                  <div
                    className="leading-none"
                    style={{
                      fontFamily: RUBIK_STACK,
                      fontWeight: 800,
                      fontSize: "9.5px",
                      letterSpacing: "0.22em",
                      color: "rgba(160,235,255,.78)",
                    }}
                  >
                    SPLASH
                  </div>
                  <h2
                    className="mt-[9px] text-[21px] font-extrabold tracking-[-0.025em] text-white leading-[1.15]"
                    style={{ textShadow: "0 2px 18px rgba(4,24,38,.55)" }}
                  >
                    이번 주말 수영
                  </h2>
                  <p
                    data-testid="swim-vote-weekend"
                    className="mt-[7px] text-[13px] font-medium text-white/66 tracking-[-0.005em] leading-[1.3] tabular-nums"
                  >
                    {data
                      ? weekendLong(data.weekend)
                      : loading
                        ? "투표 현황을 불러오는 중..."
                        : "투표 현황을 불러오지 못했어요."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="주말 수영 투표 닫기"
                  data-testid="swim-vote-close"
                  className="relative flex-none w-[34px] h-[34px] rounded-full flex items-center justify-center text-white/80 transition-all hover:brightness-125 active:scale-95"
                  style={{
                    background: "rgba(255,255,255,.09)",
                    border: "1px solid rgba(255,255,255,.14)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,.14)",
                  }}
                >
                  <X className="w-[16px] h-[16px]" strokeWidth={2.2} />
                </button>
              </div>
            </div>

            {/* 내부 스크롤 본문 */}
            <div
              data-testid="swim-vote-modal-body"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-[18px] pt-[16px] pb-[calc(env(safe-area-inset-bottom,0px)+18px)]"
            >
              {error && (
                <p
                  role="alert"
                  className="mb-[12px] rounded-[14px] border border-[#FF8A6B]/35 bg-[#FF8A6B]/10 px-[12px] py-[8px] text-[10.5px] font-bold text-[#FFB3A0] leading-snug"
                >
                  {error}
                </p>
              )}

              {!data ? (
                <p className="py-[48px] text-center text-[12px] font-semibold text-white/40">
                  {loading
                    ? "투표 현황을 불러오는 중..."
                    : "투표 현황을 불러오지 못했어요."}
                </p>
              ) : (
                <>
                  {/* 세로형 선택 카드 3장 — 토 / 일 / 불참 */}
                  <div className="flex flex-col gap-[10px]">
                    {CHOICES.map((choice) => {
                      const selected = myVote[choice];
                      const isAbsent = choice === "absent";
                      const count = data.summary[choice];
                      return (
                        <button
                          key={choice}
                          type="button"
                          data-testid={`swim-choice-${choice}`}
                          aria-pressed={selected}
                          aria-label={`${SWIM_CHOICE_LABEL[choice]} ${
                            selected ? "선택됨 — 다시 누르면 해제" : "선택"
                          }`}
                          onClick={() => void onToggle(currentUserName, choice)}
                          className={`flex items-center gap-[10px] h-[64px] w-full rounded-[18px] pl-[17px] pr-[15px] text-left transition-all active:scale-[0.985] ${
                            selected
                              ? "border"
                              : "border border-white/[0.085] bg-white/[0.035]"
                          }`}
                          style={
                            selected
                              ? {
                                  background:
                                    "linear-gradient(115deg, rgba(30,200,255,.2) 0%, rgba(30,200,255,.07) 55%, rgba(30,200,255,.03) 100%)",
                                  borderColor: "rgba(124,235,255,.52)",
                                  boxShadow:
                                    "inset 0 1px 0 rgba(255,255,255,.16), inset 0 0 24px rgba(30,200,255,.08), 0 10px 26px -16px rgba(30,200,255,.7)",
                                }
                              : {
                                  boxShadow:
                                    "inset 0 1px 0 rgba(255,255,255,.05)",
                                }
                          }
                        >
                          <span
                            className={`leading-none ${
                              isAbsent
                                ? "text-[15.5px] font-bold"
                                : "text-[17px] font-extrabold min-w-[20px] tracking-[-0.01em]"
                            } ${selected ? "text-white" : "text-white/70"}`}
                          >
                            {SWIM_CHOICE_LABEL[choice]}
                          </span>
                          {!isAbsent && (
                            <span
                              className={`ml-[2px] text-[12px] font-medium tabular-nums tracking-[0.01em] ${
                                selected ? "text-[#BEF0FF]/75" : "text-white/40"
                              }`}
                            >
                              {choice === "sat"
                                ? data.weekend.satShort
                                : data.weekend.sunShort}
                            </span>
                          )}
                          <span className="flex-1" />
                          <span
                            data-testid={`swim-count-${choice}`}
                            className={`mr-[11px] text-[13.5px] font-bold tabular-nums tracking-[-0.01em] ${
                              selected ? "text-[#9FEEFF]" : "text-white/45"
                            }`}
                          >
                            {count}명
                          </span>
                          <span
                            aria-hidden="true"
                            className={`flex-none w-[24px] h-[24px] rounded-full flex items-center justify-center ${
                              selected ? "" : "border-[1.5px] border-white/16 text-transparent"
                            }`}
                            style={
                              selected
                                ? {
                                    background:
                                      "linear-gradient(150deg,#8DEFFF,#1EC8FF)",
                                    color: "#04131C",
                                    boxShadow:
                                      "0 0 14px rgba(30,200,255,.55), inset 0 1px 0 rgba(255,255,255,.5)",
                                  }
                                : undefined
                            }
                          >
                            <Check className="w-[13px] h-[13px]" strokeWidth={3.4} />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* 참여 현황 — 도트 + 1단 리스트 */}
                  <div className="mt-[20px]">
                    <div className="flex items-center justify-between text-[11.5px] font-semibold tracking-[0.02em] text-white/42 leading-none">
                      <span>참여 현황</span>
                      <span className="tabular-nums">{data.members.length}명</span>
                    </div>
                    <div className="mt-[13px]">
                      {groups.map((g, idx) => (
                        <div
                          key={g.key}
                          data-testid={`swim-group-${g.key}`}
                          className={`flex items-start gap-[9px] py-[8px] ${
                            idx > 0 ? "border-t border-white/[0.05]" : ""
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="flex-none w-[6px] h-[6px] rounded-full mt-[5.5px]"
                            style={{ background: g.dot, boxShadow: g.glow }}
                          />
                          <span className="flex-none w-[62px] text-[12px] font-bold tracking-[-0.01em] text-white/86 leading-[1.6] tabular-nums whitespace-nowrap">
                            {g.label} {g.names.length}명
                          </span>
                          <span className="flex-1 text-[12.5px] font-medium text-white/72 leading-[1.6] tracking-[-0.005em] break-keep">
                            {g.names.length === 0 ? (
                              <span className="text-white/25">없음</span>
                            ) : (
                              g.names.map((name, i) => (
                                <React.Fragment key={name}>
                                  {i > 0 && (
                                    <span className="text-white/40"> · </span>
                                  )}
                                  {name === currentUserName ? (
                                    <b className="font-bold text-[#EAFBFF]">{name}</b>
                                  ) : (
                                    name
                                  )}
                                </React.Fragment>
                              ))
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 하단 액션 바 — 카톡 독려 문구 복사 + 테스트 ⌄ */}
                  <div className="mt-[18px] flex items-center gap-[10px]">
                    <button
                      type="button"
                      onClick={handleCopy}
                      disabled={!nudgeMessage}
                      data-testid="swim-copy-nudge"
                      aria-label="카톡 독려 문구 복사"
                      className="flex-1 h-[48px] rounded-full flex items-center justify-center gap-[8px] text-[14px] font-extrabold tracking-[-0.015em] text-[#04131E] transition-all active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
                      style={{
                        background: copied
                          ? "linear-gradient(135deg,#8DEFFF 0%,#56DEFF 50%,#22B4FF 100%)"
                          : "linear-gradient(135deg,#56DEFF 0%,#22B4FF 48%,#2B8CFF 100%)",
                        boxShadow:
                          "0 12px 30px -10px rgba(30,200,255,.65), inset 0 1px 0 rgba(255,255,255,.5)",
                      }}
                    >
                      {copied ? (
                        <Check className="w-[15px] h-[15px]" strokeWidth={2.6} />
                      ) : (
                        <Copy className="w-[15px] h-[15px]" strokeWidth={2.4} />
                      )}
                      {!nudgeMessage
                        ? "모두 투표 완료"
                        : copied
                          ? "복사됨"
                          : "카톡 독려 문구 복사"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTestOpen((v) => !v)}
                      aria-expanded={testOpen}
                      aria-label="가상 투표 테스트 펼치기"
                      data-testid="swim-test-toggle"
                      className="flex-none h-[48px] px-[4px] flex items-center gap-[4px] text-[12px] font-semibold text-white/48 tracking-[0.01em] whitespace-nowrap transition-all active:scale-95"
                    >
                      테스트
                      <ChevronDown
                        className={`w-[11px] h-[11px] transition-transform ${
                          testOpen ? "rotate-180" : ""
                        }`}
                        strokeWidth={2.4}
                      />
                    </button>
                  </div>

                  {copied && (
                    <p
                      role="status"
                      className="mt-[8px] px-[4px] text-[10.5px] font-bold text-[#7CEBFF]"
                    >
                      독려 문구를 복사했어요. 단체방에 붙여 넣으면 돼요.
                    </p>
                  )}
                  {copyError && (
                    <p
                      role="alert"
                      className="mt-[8px] px-[4px] text-[10.5px] font-bold text-[#FFB3A0]"
                    >
                      {copyError}
                    </p>
                  )}
                  {!nudgeMessage && (
                    <p
                      data-testid="swim-nudge-empty"
                      className="mt-[8px] px-[4px] text-[10.5px] font-semibold text-white/40 leading-snug"
                    >
                      {data.members.length}명 모두 투표를 마쳤어요. 독려할 사람이 없어요.
                    </p>
                  )}

                  {/* 가상 투표 테스트 — `테스트 ⌄`를 눌렀을 때만 펼쳐진다 */}
                  {testOpen && (
                    <div
                      data-testid="swim-test-panel"
                      className="mt-[12px] rounded-[18px] border border-dashed border-white/[0.16] bg-white/[0.025] px-[12px] pt-[12px] pb-[10px]"
                    >
                      <p className="text-[11.5px] font-extrabold text-white/85">
                        가상 투표 테스트
                      </p>
                      <p className="mt-[2px] text-[10px] font-semibold text-white/40 leading-snug">
                        테스트 데이터 · 실제 다른 모임원 계정에는 아무 영향 없어요
                      </p>
                      <div className="mt-[10px] space-y-[6px]">
                        {otherMembers.map((name) => {
                          const f = normalizeSwimVoteFlags(
                            normalizedVotes[name]
                          );
                          return (
                            <div
                              key={name}
                              data-testid={`swim-test-row-${name}`}
                              className="flex items-center justify-between gap-[8px]"
                            >
                              <span className="text-[11.5px] font-extrabold text-white/82 truncate">
                                {name}
                              </span>
                              <div className="flex items-center gap-[4px] shrink-0">
                                {CHOICES.map((choice) => {
                                  const on = f[choice];
                                  const isAbsent = choice === "absent";
                                  return (
                                    <button
                                      key={choice}
                                      type="button"
                                      data-testid={`swim-test-${name}-${choice}`}
                                      aria-pressed={on}
                                      aria-label={`${name} ${SWIM_CHOICE_LABEL[choice]} ${on ? "해제" : "선택"}`}
                                      onClick={() => void onToggle(name, choice)}
                                      className={`px-[8px] py-[4px] rounded-full text-[10px] font-black leading-none transition-all active:scale-95 ${
                                        on
                                          ? ""
                                          : "bg-white/[0.04] text-white/45 border border-white/10 hover:bg-white/[0.08]"
                                      }`}
                                      style={
                                        on
                                          ? isAbsent
                                            ? {
                                                background:
                                                  "linear-gradient(135deg,#FFB09E,#FF8A6B)",
                                                color: "#1C0904",
                                                boxShadow:
                                                  "0 0 12px rgba(255,138,107,.35)",
                                              }
                                            : {
                                                background:
                                                  "linear-gradient(135deg,#8DEFFF,#1EC8FF)",
                                                color: "#04131C",
                                                boxShadow:
                                                  "0 0 12px rgba(30,200,255,.45)",
                                              }
                                          : undefined
                                      }
                                    >
                                      {SWIM_CHOICE_LABEL[choice]}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={handleReset}
                        data-testid="swim-reset"
                        className="mt-[8px] w-full py-[8px] rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10.5px] font-black text-white/70 flex items-center justify-center gap-[6px] transition-all active:scale-[0.98]"
                      >
                        <RotateCcw className="w-[12px] h-[12px]" />
                        이번 주말 테스트 데이터 초기화
                      </button>

                      {/* 웹 푸시 알림 테스트 — 이 폰(김민재님)으로만 */}
                      <div
                        data-testid="swim-push-block"
                        className="mt-[12px] pt-[12px] border-t border-white/[0.08]"
                      >
                        <div className="flex items-center justify-between gap-[8px]">
                          <p className="text-[11.5px] font-extrabold text-white/85">
                            웹 푸시 알림 테스트
                          </p>
                          <span
                            data-testid="swim-push-status"
                            className={`inline-flex items-center gap-[5px] px-[8px] py-[3.5px] rounded-full text-[9.5px] font-black leading-none tracking-[0.01em] whitespace-nowrap ${
                              thisDeviceOn
                                ? "text-[#A6ECFF] bg-[#1EC8FF]/15 border border-[#7CEBFF]/35"
                                : pushPermission === "denied" ||
                                    !pushSupported
                                  ? "text-[#FFB3A0] bg-[#FF8A6B]/12 border border-[#FF8A6B]/30"
                                  : "text-white/55 bg-white/[0.05] border border-white/10"
                            }`}
                          >
                            <i
                              aria-hidden="true"
                              className="block w-[5px] h-[5px] rounded-full"
                              style={{
                                background: thisDeviceOn
                                  ? "#1EC8FF"
                                  : pushPermission === "denied" ||
                                      !pushSupported
                                    ? "#FF8A6B"
                                    : "#5B6270",
                                boxShadow: thisDeviceOn
                                  ? "0 0 8px rgba(30,200,255,.85)"
                                  : "none",
                              }}
                            />
                            {pushStatusText}
                          </span>
                        </div>
                        <p className="mt-[3px] text-[10px] font-semibold text-white/40 leading-snug">
                          투표가 열릴 때 · 마감 직전에 이 폰으로 알림이 와요
                        </p>

                        {pushPermission === "denied" && (
                          <p
                            data-testid="swim-push-guide"
                            role="alert"
                            className="mt-[8px] rounded-[12px] border border-[#FF8A6B]/30 bg-[#FF8A6B]/10 px-[10px] py-[7px] text-[10px] font-bold text-[#FFB3A0] leading-snug"
                          >
                            {PUSH_GUIDE}
                          </p>
                        )}

                        <div className="mt-[9px] flex items-center gap-[6px]">
                          <button
                            type="button"
                            data-testid="swim-push-toggle"
                            onClick={() =>
                              void (thisDeviceOn
                                ? handlePushOff()
                                : handlePushOn())
                            }
                            disabled={
                              !pushSupported ||
                              pushPermission === "denied" ||
                              Boolean(pushBusy)
                            }
                            className={`flex-1 h-[38px] rounded-full px-[10px] flex items-center justify-center gap-[6px] text-[11.5px] font-extrabold tracking-[-0.01em] whitespace-nowrap transition-all active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100 ${
                              thisDeviceOn
                                ? "bg-white/[0.06] text-white/80 border border-white/12 hover:bg-white/[0.1]"
                                : "text-[#04131E]"
                            }`}
                            style={
                              thisDeviceOn
                                ? undefined
                                : {
                                    background:
                                      "linear-gradient(135deg,#56DEFF 0%,#22B4FF 100%)",
                                    boxShadow:
                                      "0 8px 22px -12px rgba(30,200,255,.7), inset 0 1px 0 rgba(255,255,255,.45)",
                                  }
                            }
                          >
                            {pushBusy === "on"
                              ? "켜는 중..."
                              : pushBusy === "off"
                                ? "끄는 중..."
                                : thisDeviceOn
                                  ? "알림 끄기"
                                  : "이 폰 알림 켜기"}
                          </button>
                          <button
                            type="button"
                            data-testid="swim-badge-clear"
                            onClick={handleBadgeClear}
                            disabled={!badgeSupported}
                            className="flex-none h-[38px] px-[11px] rounded-full bg-white/[0.04] border border-white/10 text-[10.5px] font-bold text-white/60 whitespace-nowrap transition-all hover:bg-white/[0.08] active:scale-[0.98] disabled:opacity-35 disabled:active:scale-100"
                          >
                            앱 배지 지우기
                          </button>
                        </div>

                        <div className="mt-[6px] flex flex-col gap-[5px]">
                          <button
                            type="button"
                            data-testid="swim-push-test-open"
                            onClick={() => void handlePushTest("open")}
                            disabled={!canSendTest}
                            className="w-full h-[36px] rounded-[12px] bg-white/[0.04] border border-white/10 text-[11px] font-bold text-white/82 transition-all hover:bg-white/[0.08] active:scale-[0.985] disabled:opacity-35 disabled:active:scale-100"
                          >
                            {pushBusy === "open"
                              ? "보내는 중..."
                              : "📢 투표 오픈 알림 테스트"}
                          </button>
                          <button
                            type="button"
                            data-testid="swim-push-test-closing"
                            onClick={() => void handlePushTest("closing")}
                            disabled={!canSendTest}
                            className="w-full h-[36px] rounded-[12px] bg-white/[0.04] border border-white/10 text-[11px] font-bold text-white/82 transition-all hover:bg-white/[0.08] active:scale-[0.985] disabled:opacity-35 disabled:active:scale-100"
                          >
                            {pushBusy === "closing"
                              ? "보내는 중..."
                              : "⏰ 마감 직전 알림 테스트"}
                          </button>
                        </div>

                        {pushMessage && (
                          <p
                            data-testid="swim-push-result"
                            role={
                              pushMessage.tone === "error" ? "alert" : "status"
                            }
                            className={`mt-[7px] px-[2px] text-[10.5px] font-bold leading-snug ${
                              pushMessage.tone === "error"
                                ? "text-[#FFB3A0]"
                                : "text-[#7CEBFF]"
                            }`}
                          >
                            {pushMessage.text}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
