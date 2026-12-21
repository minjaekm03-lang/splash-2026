"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, Smartphone, X } from "lucide-react";
import { hasInstallQuery, stripInstallQuery } from "@/lib/installQuery";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type InstallPromptWindow = Window & {
  __splashInstallPrompt?: BeforeInstallPromptEvent | null;
};

function isStandaloneNow(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/** 설치 안내 모달과 공유하는 상태 — OS 탭, 설치된 앱(standalone) 여부, 안드로이드 설치 프롬프트 */
function useInstallGuideState() {
  const [osTab, setOsTab] = useState<"ios" | "android">("ios");
  const [isStandalone, setIsStandalone] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    setIsStandalone(isStandaloneNow());

    const ua = navigator.userAgent.toLowerCase();
    if (/android/.test(ua)) {
      setOsTab("android");
    } else {
      setOsTab("ios");
    }

    // layout.tsx의 head 스크립트가 첫 실행 전에 잡아 둔 이벤트가 있으면 바로 가져온다
    const win = window as InstallPromptWindow;
    if (win.__splashInstallPrompt) setDeferredPrompt(win.__splashInstallPrompt);

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      const ev = e as BeforeInstallPromptEvent;
      win.__splashInstallPrompt = ev;
      setDeferredPrompt(ev);
    };
    const handleInstalled = () => {
      win.__splashInstallPrompt = null;
      setDeferredPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  return { osTab, setOsTab, isStandalone, deferredPrompt, setDeferredPrompt };
}

type InstallGuideState = ReturnType<typeof useInstallGuideState>;

function InstallGuideDialog({
  open,
  onClose,
  guide,
}: {
  open: boolean;
  onClose: () => void;
  guide: InstallGuideState;
}) {
  const { osTab, setOsTab, isStandalone, deferredPrompt, setDeferredPrompt } =
    guide;

  // ESC로 닫기
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handleDirectInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      (window as InstallPromptWindow).__splashInstallPrompt = null;
      setDeferredPrompt(null);
      onClose();
    }
  };

  if (isStandalone) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="앱 설치 안내"
            data-testid="install-guide-modal"
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[30px] bg-[#14141C] border border-white/15 p-5 sm:p-6 shadow-2xl space-y-4 max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-black text-[#1EC8FF] tracking-wider">
                  HOME SCREEN APP
                </div>
                <h3 className="text-lg sm:text-xl font-black text-white mt-0.5">
                  📲 바탕화면에 앱 추가하기
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="설치 안내 닫기"
                data-testid="install-guide-close"
                className="w-8 h-8 rounded-full bg-white/[0.08] flex items-center justify-center text-zinc-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* KakaoTalk In-App Browser Tip */}
            <div className="rounded-2xl bg-[#FFD600]/12 border border-[#FFD600]/35 px-3.5 py-2.5 text-[11px] sm:text-xs font-bold text-[#FDE68A] leading-relaxed">
              💡 카톡 안에서 열었다면 먼저 우측 하단{" "}
              <strong className="text-white">[ ··· ] → 다른 브라우저로 열기</strong>
              를 눌러주세요!
            </div>

            {/* Direct Install Button for Chrome/Android if available */}
            {deferredPrompt && (
              <button
                type="button"
                onClick={handleDirectInstall}
                data-testid="install-guide-direct"
                className="w-full py-3.5 rounded-full bg-[#1EC8FF] text-black font-black text-sm flex items-center justify-center gap-1.5 shadow-[0_8px_24px_rgba(30,200,255,0.35)] hover:brightness-110 active:scale-95 transition-all"
              >
                <Download className="w-4 h-4" />
                지금 바로 홈 화면에 설치하기
              </button>
            )}

            {/* OS Switcher */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-black/50 border border-white/10">
              <button
                type="button"
                onClick={() => setOsTab("ios")}
                className={`py-2 rounded-full text-xs font-black transition-all ${
                  osTab === "ios"
                    ? "bg-[#00E5FF] text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                🍎 아이폰 (Safari)
              </button>
              <button
                type="button"
                onClick={() => setOsTab("android")}
                className={`py-2 rounded-full text-xs font-black transition-all ${
                  osTab === "android"
                    ? "bg-[#1EC8FF] text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                🤖 갤럭시 (Chrome 등)
              </button>
            </div>

            {osTab === "ios" ? (
              <div className="space-y-2.5">
                {[
                  {
                    step: "1",
                    text: "Safari 브라우저로 링크에 접속한 뒤, 화면 하단 가운데 공유 버튼(⬆️)을 눌러주세요.",
                  },
                  {
                    step: "2",
                    text: "올라온 메뉴를 아래로 살짝 내려 「홈 화면에 추가」를 선택하세요.",
                  },
                  {
                    step: "3",
                    text: "우측 상단 「추가」를 누르면 바탕화면에 SPLASH 앱 아이콘이 생겨요!",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 flex items-start gap-3"
                  >
                    <span className="w-6 h-6 rounded-lg bg-[#00E5FF] text-black font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </span>
                    <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed font-medium">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {[
                  {
                    step: "1",
                    text: "Chrome(우측 상단 ⋮) 또는 삼성인터넷(하단 ≡) 메뉴 버튼을 눌러주세요.",
                  },
                  {
                    step: "2",
                    text: "메뉴에서 「홈 화면에 추가」 또는 「앱 설치」를 선택하세요.",
                  },
                  {
                    step: "3",
                    text: "「추가 / 설치」를 누르면 바탕화면에 SPLASH 앱이 생성되어 전체화면으로 바로 열려요!",
                  },
                ].map((item) => (
                  <div
                    key={item.step}
                    className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 flex items-start gap-3"
                  >
                    <span className="w-6 h-6 rounded-lg bg-[#1EC8FF] text-black font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                      {item.step}
                    </span>
                    <p className="text-xs sm:text-sm text-zinc-200 leading-relaxed font-medium">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              data-testid="install-guide-confirm"
              className="w-full py-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-extrabold text-zinc-200"
            >
              확인했어요
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function InstallAppGuideButton() {
  const [open, setOpen] = useState(false);
  const guide = useInstallGuideState();

  // 이미 설치된 홈 화면 앱으로 열렸으면 버튼을 숨긴다
  if (guide.isStandalone) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full rounded-[20px] bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 px-4 py-3 flex items-center justify-between gap-3 transition-all text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#1EC8FF]/15 border border-[#1EC8FF]/40 flex items-center justify-center text-[#1EC8FF] shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-black text-white">
              바탕화면에 앱처럼 추가하기
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              아이폰 · 갤럭시 홈 화면에 SPLASH 아이콘 만드는 법
            </div>
          </div>
        </div>
        <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-white/[0.08] text-zinc-200 shrink-0">
          방법 보기
        </span>
      </button>

      <InstallGuideDialog
        open={open}
        onClose={() => setOpen(false)}
        guide={guide}
      />
    </>
  );
}

/**
 * 설치 QR(`?install=1`)로 접속하면 로그인 전 화면(`/`)이든 홈(`/home`)이든
 * 설치 안내 모달을 바로 띄운다. 설치된 앱(standalone) 안에서 열었으면 띄우지 않는다.
 * 닫을 때는 URL에서 install 쿼리만 지워 새로고침해도 다시 뜨지 않게 한다.
 */
export function InstallGuideAutoOpen() {
  const guide = useInstallGuideState();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // 안드로이드에서 beforeinstallprompt가 이미 잡혀 있으면 바로 설치 버튼이 함께 보인다
    if (isStandaloneNow()) return;
    if (!hasInstallQuery()) return;
    setOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setOpen(false);
    stripInstallQuery();
  }, []);

  if (guide.isStandalone) return null;

  return (
    <InstallGuideDialog open={open} onClose={handleClose} guide={guide} />
  );
}
