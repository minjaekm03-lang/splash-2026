"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Lock, Sparkles, UserPlus, LogIn } from "lucide-react";
import { PinInput } from "@/components/PinInput";
import { ForcePinResetModal } from "@/components/ForcePinResetModal";
import { ALLOWED_MEMBERS, APP_SUBTITLE, APP_TITLE } from "@/lib/constants";
import { withInstallQuery } from "@/lib/installQuery";
import type { PublicUser } from "@/lib/types";

interface RosterItem {
  name: string;
  registered: boolean;
  card_theme: number;
}

// 대문이 너무 빨리 사라지지 않도록 하는 최소 노출 시간과 페이드 전환 길이
const SPLASH_MIN_MS = 1000;
const SPLASH_FADE_MS = 450;

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signup" | "login">("signup");
  const [roster, setRoster] = useState<RosterItem[]>([]);
  const [selectedName, setSelectedName] = useState<string>("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [splashFadingOut, setSplashFadingOut] = useState(false);
  const [resetPendingUser, setResetPendingUser] = useState<PublicUser | null>(null);

  useEffect(() => {
    let active = true;
    const startedAt = Date.now();

    const waitForMinimumSplash = async () => {
      const remaining = SPLASH_MIN_MS - (Date.now() - startedAt);
      if (remaining > 0) {
        await new Promise((resolve) => setTimeout(resolve, remaining));
      }
    };

    async function init() {
      let redirectTarget: string | null = null;
      try {
        const [meRes, rosterRes] = await Promise.all([
          fetch("/api/auth/me", { cache: "no-store" }),
          fetch("/api/auth/roster", { cache: "no-store" }),
        ]);
        if (!active) return;

        if (meRes.ok) {
          const meData = await meRes.json();
          if (meData.user) {
            if (meData.user.pin_reset_required) {
              setResetPendingUser(meData.user);
            } else {
              redirectTarget = meData.user.profile_completed ? "/home" : "/onboarding";
            }
          }
        }
        if (!redirectTarget && rosterRes.ok) {
          const rosterData = await rosterRes.json();
          setRoster(rosterData.roster || []);
        }
      } catch {
        // ignore
      }

      // 세션이 이미 있어도 대문을 잠깐 보여 준 뒤 은은하게 넘어간다
      await waitForMinimumSplash();
      if (!active) return;

      if (redirectTarget) {
        setSplashFadingOut(true);
        const target = redirectTarget;
        window.setTimeout(() => {
          if (active) router.replace(withInstallQuery(target));
        }, SPLASH_FADE_MS - 60);
        return;
      }

      setCheckingSession(false);
    }
    init();
    return () => {
      active = false;
    };
  }, [router]);

  const handleSelectName = (item: RosterItem) => {
    setSelectedName(item.name);
    setError("");
    setNotice("");
    if (mode === "signup" && item.registered) {
      setMode("login");
      setConfirmPin("");
      setNotice(`${item.name}님은 이미 가입되어 있어요! 비밀번호 4자리로 로그인해 주세요.`);
    } else if (mode === "login" && !item.registered) {
      setMode("signup");
      setNotice(`${item.name}님은 아직 가입 전이에요! 비밀번호 4자리를 설정해 주세요.`);
    }
  };

  const confirmMatchState: "idle" | "match" | "mismatch" =
    confirmPin.length === 0
      ? "idle"
      : confirmPin.length === 4 && pin === confirmPin
      ? "match"
      : confirmPin.length === 4
      ? "mismatch"
      : "idle";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");

    if (!selectedName) {
      setError("먼저 위 명단에서 본인 이름을 선택해 주세요!");
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError("비밀번호는 숫자 4자리로 입력해 주세요.");
      return;
    }
    if (mode === "signup" && pin !== confirmPin) {
      setError("비밀번호 확인이 서로 다릅니다. 똑같이 입력해 주세요!");
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "signup"
            ? { name: selectedName, pin, confirmPin }
            : { name: selectedName, pin }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "오류가 발생했습니다.");
        setLoading(false);
        return;
      }

      if (data.user.pin_reset_required) {
        setResetPendingUser(data.user);
        setLoading(false);
        return;
      }

      if (data.user.profile_completed) {
        router.replace(withInstallQuery("/home"));
      } else {
        router.replace(withInstallQuery("/onboarding"));
      }
    } catch {
      setError("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] bg-[#0B0B0E]">
      {/* ================= SPLASH (대문) ================= */}
      <AnimatePresence>
        {checkingSession && (
          <motion.div
            key="splash"
            initial={false}
            animate={splashFadingOut ? { opacity: 0 } : { opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: SPLASH_FADE_MS / 1000, ease: "easeOut" }}
            className="fixed inset-0 z-50 min-h-[100dvh] bg-[#0B0B0E] noise-overlay overflow-hidden flex flex-col items-center justify-center px-6"
          >
        {/* Ambient neon sky-blue wash */}
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 w-[340px] h-[340px] rounded-full animate-pulse-glow"
            style={{
              background:
                "radial-gradient(circle, rgba(30,200,255,0.34) 0%, rgba(43,140,255,0.16) 45%, transparent 72%)",
              filter: "blur(46px)",
            }}
          />
          <div className="absolute -bottom-28 left-1/4 w-80 h-80 rounded-full bg-[#00E5FF]/10 blur-[130px]" />
          <div className="absolute -top-24 right-0 w-72 h-72 rounded-full bg-[#FF2E93]/8 blur-[130px]" />
        </div>

        <div className="relative z-10 flex flex-col items-center">
          {/* Hero character — huge, floating, backlit */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.55, ease: "easeOut" }}
            className="relative mb-3"
          >
            <div
              aria-hidden
              className="absolute inset-0 -m-10 rounded-full animate-pulse-glow"
              style={{
                background:
                  "radial-gradient(circle, rgba(30,200,255,0.62) 0%, rgba(43,140,255,0.26) 42%, transparent 70%)",
                filter: "blur(26px)",
              }}
            />
            <div aria-hidden className="absolute inset-3 rounded-[36%] bg-[#1EC8FF]/40 blur-3xl" />
            <div
              aria-hidden
              className="absolute -bottom-4 left-1/2 -translate-x-1/2 w-32 h-4 rounded-[50%] bg-[#1EC8FF]/30 blur-lg animate-pulse-glow"
            />
            <img
              src="/splash-character.png"
              alt="2026 SPLASH 파도 캐릭터"
              width={176}
              height={189}
              className="select-none pointer-events-none relative w-[168px] h-[168px] sm:w-44 sm:h-44 object-contain animate-float-soft drop-shadow-[0_24px_50px_rgba(30,200,255,0.42)]"
            />
          </motion.div>

          {/* Wordmark */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.12, ease: "easeOut" }}
            className="text-center"
          >
            <p className="font-display text-[11px] font-bold tracking-[0.55em] pl-[0.55em] text-[#8AF0FF]/80">
              2026
            </p>
            <h1 className="mt-1 font-poster text-[46px] sm:text-[52px] font-extrabold tracking-[-0.03em] leading-[0.92]">
              <span className="bg-gradient-to-r from-[#3FA9FF] via-[#1EC8FF] to-[#8AF0FF] bg-clip-text text-transparent">
                SPLASH
              </span>
            </h1>
            <p className="mt-2.5 text-[12.5px] font-semibold tracking-[0.02em] text-zinc-400">
              {APP_SUBTITLE}
            </p>
          </motion.div>

          {/* Minimal indeterminate loader */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="mt-9 w-[142px] sm:w-40"
          >
            <div className="h-[3px] w-full rounded-full bg-white/[0.12] overflow-hidden">
              <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#1EC8FF] to-[#8AF0FF] animate-loading-sweep" />
            </div>
          </motion.div>
        </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= LOGIN / SIGNUP ================= */}
      {!checkingSession && (
        <motion.main
          key="auth"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: (SPLASH_FADE_MS + 100) / 1000, ease: "easeOut" }}
          className="relative min-h-[100dvh] bg-[#0B0B0E] noise-overlay overflow-hidden flex flex-col items-center justify-center px-4 safe-page"
        >
      {/* Spotify Year-End Ambient Neon Blobs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-28 -left-24 w-96 h-96 rounded-full bg-[#1EC8FF]/20 blur-[120px] animate-pulse-glow" />
        <div className="absolute top-1/3 -right-28 w-96 h-96 rounded-full bg-[#FF2E93]/18 blur-[120px]" />
        <div className="absolute -bottom-24 left-1/4 w-96 h-96 rounded-full bg-[#00E5FF]/15 blur-[130px]" />
      </div>

      {/* Diagonal Pool Lane Kinetic SVG */}
      <svg
        className="pointer-events-none fixed inset-0 w-full h-full opacity-[0.06]"
        preserveAspectRatio="none"
        viewBox="0 0 1200 800"
      >
        <path d="M-100 650 Q 300 480, 650 620 T 1350 450" stroke="#1EC8FF" strokeWidth="18" fill="none" />
        <path d="M-100 710 Q 300 540, 650 680 T 1350 510" stroke="#00E5FF" strokeWidth="10" fill="none" />
        <path d="M-100 180 Q 320 60, 700 190 T 1350 90" stroke="#FF2E93" strokeWidth="14" fill="none" />
      </svg>

      <div className="relative z-10 w-full max-w-md space-y-6">
        {/* ================= POSTER HERO HEADER ================= */}
        <motion.div
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-2.5"
        >
          <div className="relative mx-auto mb-2 w-[100px] h-[100px] sm:w-[108px] sm:h-[108px]">
            <div
              aria-hidden
              className="absolute inset-1 rounded-full bg-[#1EC8FF]/30 blur-2xl"
            />
            <img
              src="/splash-character.png"
              alt="2026 SPLASH 파도 캐릭터"
              width={108}
              height={116}
              className="select-none pointer-events-none relative w-full h-full object-contain drop-shadow-[0_12px_28px_rgba(30,200,255,0.32)]"
            />
          </div>

          <h1 className="font-poster text-5xl sm:text-6xl font-extrabold tracking-tight leading-[0.94]">
            <span className="block text-white">2026</span>
            <span className="block bg-gradient-to-r from-[#2B8CFF] via-[#1EC8FF] to-[#6FE9FF] bg-clip-text text-transparent">
              SPLASH
            </span>
          </h1>
          <p className="text-sm font-medium text-zinc-400">
            {APP_SUBTITLE}
          </p>
        </motion.div>

        {/* ================= AUTH CARD ================= */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="rounded-[32px] bg-[#14141A]/90 backdrop-blur-2xl border border-white/12 p-5 sm:p-6 shadow-[0_24px_80px_rgba(0,0,0,0.65)]"
        >
          {/* Mode Switcher (Default: 회원가입) */}
          <div className="relative grid grid-cols-2 gap-1.5 p-1.5 rounded-full bg-black/50 border border-white/10 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError("");
                setNotice("");
              }}
              className="relative py-2.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-1.5"
            >
              {mode === "signup" && (
                <motion.span
                  layoutId="auth-mode-pill"
                  className="absolute inset-0 rounded-full bg-[#1EC8FF] shadow-[0_4px_20px_rgba(30,200,255,0.35)]"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <span
                className={`relative z-10 flex items-center justify-center gap-1.5 transition-colors ${
                  mode === "signup" ? "text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                <UserPlus className="w-4 h-4" />
                회원가입
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
                setNotice("");
              }}
              className="relative py-2.5 rounded-full text-sm font-extrabold flex items-center justify-center gap-1.5"
            >
              {mode === "login" && (
                <motion.span
                  layoutId="auth-mode-pill"
                  className="absolute inset-0 rounded-full bg-[#1EC8FF] shadow-[0_4px_20px_rgba(30,200,255,0.35)]"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                />
              )}
              <span
                className={`relative z-10 flex items-center justify-center gap-1.5 transition-colors ${
                  mode === "login" ? "text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                <LogIn className="w-4 h-4" />
                로그인
              </span>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Step 1: 15-Member Whitelist Name Picker */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold tracking-wide text-zinc-300">
                  1. 본인 이름을 선택하세요 ({ALLOWED_MEMBERS.length}명 명단)
                </label>
                {selectedName && (
                  <span className="text-xs font-extrabold text-[#1EC8FF]">
                    선택: {selectedName}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {roster.map((item) => {
                  const isSelected = selectedName === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => handleSelectName(item)}
                      className={`relative py-2.5 px-2 rounded-2xl text-sm font-bold transition-all border flex items-center justify-center gap-1 ${
                        isSelected
                          ? "bg-[#1EC8FF] text-black border-[#1EC8FF] scale-[1.03] shadow-[0_6px_18px_rgba(30,200,255,0.35)]"
                          : item.registered
                          ? "bg-white/[0.06] text-white border-white/15 hover:bg-white/[0.12]"
                          : "bg-white/[0.025] text-zinc-300 border-white/[0.08] hover:border-white/25 hover:text-white"
                      }`}
                    >
                      <span>{item.name}</span>
                      {item.registered && (
                        <span
                          title="가입 완료"
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? "bg-black" : "bg-[#1EC8FF]"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-zinc-500 flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#1EC8FF]" />
                파란 점이 표시된 이름은 이미 가입 완료된 멤버예요
              </p>
            </div>

            {/* Step 2: 4-Digit Numeric PIN */}
            <div className="space-y-4 pt-1">
              <PinInput
                label="2. 비밀번호 (숫자 4자리)"
                value={pin}
                onChange={(val) => {
                  setPin(val);
                  setError("");
                }}
                helper={pin.length === 4 ? "4자리 입력 완료" : `${pin.length}/4`}
                matchState={pin.length === 4 ? "match" : "idle"}
              />

              <AnimatePresence initial={false}>
                {mode === "signup" && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden"
                  >
                    <PinInput
                      label="3. 비밀번호 한 번 더 확인"
                      value={confirmPin}
                      onChange={(val) => {
                        setConfirmPin(val);
                        setError("");
                      }}
                      helper={
                        confirmMatchState === "match"
                          ? "일치해요!"
                          : confirmMatchState === "mismatch"
                          ? "비밀번호가 달라요"
                          : "잊지 않게 한 번 더!"
                      }
                      matchState={confirmMatchState}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Notice / Error Feedback */}
            {notice && (
              <div className="rounded-2xl bg-[#00E5FF]/10 border border-[#00E5FF]/30 px-3.5 py-2.5 text-xs font-semibold text-[#7CEEFF]">
                💡 {notice}
              </div>
            )}

            {error && (
              <div className="rounded-2xl bg-[#FF2E93]/12 border border-[#FF2E93]/40 px-3.5 py-2.5 text-xs font-semibold text-[#FF7AB8]">
                ⚠️ {error}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 rounded-full font-black text-base tracking-tight bg-[#1EC8FF] text-black hover:brightness-110 active:scale-[0.98] disabled:opacity-50 transition-all shadow-[0_10px_30px_rgba(30,200,255,0.35)] flex items-center justify-center gap-2"
            >
              {loading ? (
                <span className="w-5 h-5 rounded-full border-2 border-black border-t-transparent animate-spin" />
              ) : mode === "signup" ? (
                <>
                  <Sparkles className="w-4 h-4" />
                  가입하고 내 프로필 카드 만들기
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  입장하기
                </>
              )}
            </button>

            {mode === "login" && (
              <p className="text-center text-[11px] text-zinc-500 flex items-center justify-center gap-1">
                <Lock className="w-3 h-3" />
                비밀번호를 잊으셨나요? 관리자(김민재)에게 초기화를 요청해 주세요.
              </p>
            )}
          </form>
        </motion.div>
      </div>

      {resetPendingUser && (
        <ForcePinResetModal
          userName={resetPendingUser.name}
          onComplete={(updatedUser) => {
            const target = updatedUser || resetPendingUser;
            setResetPendingUser(null);
            router.replace(
              withInstallQuery(target.profile_completed ? "/home" : "/onboarding")
            );
          }}
        />
      )}
        </motion.main>
      )}
    </div>
  );
}
