"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Download, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppGuideButton() {
  const [open, setOpen] = useState(false);
  const [osTab, setOsTab] = useState<"ios" | "android">("ios");
  const [isStandalone, setIsStandalone] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone ===
        true;
    setIsStandalone(standalone);

    const ua = navigator.userAgent.toLowerCase();
    if (/android/.test(ua)) {
      setOsTab("android");
    } else {
      setOsTab("ios");
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  // Hide the banner cleanly once already opened as an installed home-screen app!
  if (isStandalone) return null;

  const handleDirectInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
      setOpen(false);
    }
  };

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

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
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
                  onClick={() => setOpen(false)}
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
                onClick={() => setOpen(false)}
                className="w-full py-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-extrabold text-zinc-200"
              >
                확인했어요
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
