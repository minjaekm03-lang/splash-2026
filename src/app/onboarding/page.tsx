"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  ArrowRight,
  Dices,
  Gift,
  Lock,
  RotateCw,
  Sparkles,
  Target,
  User,
  Waves,
} from "lucide-react";
import { FlipMemberCard } from "@/components/FlipMemberCard";
import { ForcePinResetModal } from "@/components/ForcePinResetModal";
import { ADJECTIVES, ALLOWED_MEMBERS, ANIMALS, BIRTH_YEARS } from "@/lib/constants";
import { withInstallQuery } from "@/lib/installQuery";
import type { PublicUser } from "@/lib/types";

const MBTI_TYPES = [
  "ENFP", "ENFJ", "ENTP", "ENTJ",
  "ESFP", "ESFJ", "ESTP", "ESTJ",
  "INFP", "INFJ", "INTP", "INTJ",
  "ISFP", "ISFJ", "ISTP", "ISTJ",
] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [step, setStep] = useState<"profile" | "manito">("profile");

  // Profile fields
  const [nickname, setNickname] = useState("");
  const [nicknameEmoji, setNicknameEmoji] = useState("🦦");
  const [mbti, setMbti] = useState("");
  const [age, setAge] = useState("");
  const [favoritePool, setFavoritePool] = useState("");
  const [obsession, setObsession] = useState("");
  const [goal2027, setGoal2027] = useState("");
  const [previewFlipped, setPreviewFlipped] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Manito draw state
  const [manitoDrawing, setManitoDrawing] = useState(false);
  const [slotName, setSlotName] = useState("???");
  const [manitoReceiver, setManitoReceiver] = useState<string | null>(null);
  const [manitoError, setManitoError] = useState("");
  // 전역 마니또 공개 여부 (기본 비공개)
  const [manitoLocked, setManitoLocked] = useState(false);

  // 마니또 공개 여부를 미리 확인해 문구·단계를 맞춘다
  useEffect(() => {
    fetch("/api/manito", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setManitoLocked(Boolean(data.locked));
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!data.user) {
          router.replace(withInstallQuery("/"));
          return;
        }
        if (data.user.profile_completed) {
          router.replace(withInstallQuery("/home"));
          return;
        }
        setUser(data.user);
        setNickname(data.user.nickname || "");
        setNicknameEmoji(data.user.nickname_emoji || "🦦");
      })
      .catch(() => router.replace(withInstallQuery("/")));
  }, [router]);

  const handleRandomNickname = () => {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
    setNickname(`${adj} ${animal.name}`);
    setNicknameEmoji(animal.emoji);
  };

  const handleNicknameChange = (val: string) => {
    setNickname(val);
    const matched = ANIMALS.find((a) => val.includes(a.name));
    if (matched) {
      setNicknameEmoji(matched.emoji);
    }
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (
      !nickname.trim() ||
      !mbti.trim() ||
      !age.trim() ||
      !favoritePool.trim() ||
      !obsession.trim() ||
      !goal2027.trim()
    ) {
      setError("모든 항목을 입력해 주셔야 다음 단계로 넘어갈 수 있어요!");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: nickname.trim(),
          nickname_emoji: nicknameEmoji,
          mbti: mbti.trim().toUpperCase(),
          age: age.trim(),
          favorite_pool: favoritePool.trim(),
          current_obsession: obsession.trim(),
          goal_2027: goal2027.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "저장에 실패했습니다.");
        setSaving(false);
        return;
      }
      setUser(data.user);

      // Check if user is in the attending Manito pool; if excluded (불참) or Manito is
      // globally locked (불참자 확정 전), go straight to /home without the draw step.
      try {
        const mRes = await fetch("/api/manito", { cache: "no-store" });
        const mData = await mRes.json();
        if (mData?.locked || mData?.excluded) {
          router.replace(withInstallQuery("/home"));
          return;
        }
      } catch {
        // fallback to step manito
      }
      setStep("manito");
    } catch {
      setError("네트워크 오류가 발생했습니다.");
      setSaving(false);
    }
  };

  const handleDrawManito = async () => {
    if (manitoDrawing || manitoReceiver) return;
    setManitoDrawing(true);
    setManitoError("");

    const others = ALLOWED_MEMBERS.filter((n) => n !== user?.name);
    let tick = 0;
    const interval = setInterval(() => {
      setSlotName(others[tick % others.length]);
      tick += 1;
    }, 75);

    try {
      const [res] = await Promise.all([
        fetch("/api/manito", { method: "POST" }),
        new Promise((resolve) => setTimeout(resolve, 1150)),
      ]);
      clearInterval(interval);

      const data = await res.json();
      if (data?.locked) {
        setManitoError(
          data.message ||
            "마니또는 아직 비공개예요. 불참자 확정 후 관리자가 공개하면 확인할 수 있어요."
        );
        setManitoDrawing(false);
        return;
      }
      if (!res.ok || !data.manito) {
        setManitoError(data.error || "마니또 배정을 불러오지 못했습니다.");
        setManitoDrawing(false);
        return;
      }

      setManitoReceiver(data.manito.receiver_name);
      setSlotName(data.manito.receiver_name);
      confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.55 },
        colors: ["#1EC8FF", "#00E5FF", "#FFD600", "#FF2E93", "#FFFFFF"],
      });
    } catch {
      clearInterval(interval);
      setManitoError("네트워크 오류가 발생했습니다. 다시 눌러주세요.");
    } finally {
      setManitoDrawing(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#0B0B0E]">
        <div className="w-9 h-9 rounded-full border-2 border-[#1EC8FF] border-t-transparent animate-spin" />
      </div>
    );
  }

  const filledCount = [
    nickname,
    mbti,
    age,
    favoritePool,
    obsession,
    goal2027,
  ].filter((s) => s.trim().length > 0).length;

  return (
    <main className="relative min-h-[100dvh] bg-[#0B0B0E] noise-overlay px-4 safe-page overflow-hidden flex items-center justify-center">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute -top-20 right-0 w-80 h-80 rounded-full bg-[#00E5FF]/20 blur-[120px]" />
        <div className="absolute bottom-0 -left-20 w-96 h-96 rounded-full bg-[#1EC8FF]/18 blur-[130px]" />
      </div>

      <AnimatePresence mode="wait">
        {step === "profile" ? (
          <motion.div
            key="step-profile"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="relative z-10 w-full max-w-4xl mx-auto space-y-6"
          >
            <div className="text-center space-y-2.5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.06] border border-white/15 text-xs font-extrabold text-[#1EC8FF]">
                {manitoLocked
                  ? "프로필 카드 작성 · 마니또는 추후 공개"
                  : "STEP 1 / 2 · 프로필 카드 작성"}
              </div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                환영해요, <span className="text-[#1EC8FF]">{user.name}</span>님!
              </h1>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                {manitoLocked ? (
                  <>
                    프로필 카드만 완성하면 바로 송년회 라운지로 들어갈 수 있어요. 마니또는
                    불참자 확정 후 관리자가 공개하면 확인할 수 있어요.
                  </>
                ) : (
                  <>
                    프로필 카드를 완성하면 바로{" "}
                    <strong className="text-white">송년회 마니또</strong>를 뽑을 수 있어요!
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Form Column */}
              <form
                onSubmit={handleSubmitProfile}
                className="md:col-span-7 rounded-[30px] bg-[#14141A]/95 border border-white/12 p-6 space-y-5 shadow-2xl"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-zinc-400">프로필 완성도</span>
                    <span className="text-[#1EC8FF]">{filledCount} / 6</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          i < filledCount ? "bg-[#1EC8FF]" : "bg-white/10"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Anonymous Nickname */}
                  <div className="rounded-2xl bg-white/[0.04] border border-white/12 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-sm font-extrabold text-white flex items-center gap-1.5">
                        <span className="text-lg leading-none">{nicknameEmoji}</span>
                        <span>익명 게시판 닉네임</span>
                      </label>
                      <button
                        type="button"
                        onClick={handleRandomNickname}
                        className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-zinc-200 flex items-center gap-1 transition-colors"
                      >
                        <Dices className="w-3.5 h-3.5 text-[#1EC8FF]" />
                        랜덤 추천
                      </button>
                    </div>

                    <input
                      type="text"
                      maxLength={14}
                      value={nickname}
                      onChange={(e) => handleNicknameChange(e.target.value)}
                      placeholder="익명 게시판에서 쓸 닉네임 (2~14자)"
                      className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-3 text-sm font-bold text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1EC8FF]"
                    />

                    <p className="text-[11px] font-semibold text-[#FFD600] flex items-center gap-1">
                      <Lock className="w-3 h-3 shrink-0" />
                      한 번 확정하면 변경할 수 없어요! (중복 불가)
                    </p>
                  </div>

                  {/* MBTI + Birth Year Row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-sm font-extrabold text-[#1EC8FF]">
                        <User className="w-4 h-4" />
                        MBTI
                      </label>
                      <select
                        value={mbti}
                        onChange={(e) => setMbti(e.target.value)}
                        className="w-full rounded-2xl bg-[#1C1C26] border border-white/12 px-3.5 py-3.5 text-sm font-bold text-white focus:outline-none focus:border-[#1EC8FF]"
                      >
                        <option value="">선택하세요</option>
                        {MBTI_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {type}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="flex items-center gap-1.5 text-sm font-extrabold text-[#1EC8FF]">
                        몇년생
                      </label>
                      <select
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        className="w-full rounded-2xl bg-[#1C1C26] border border-white/12 px-3.5 py-3.5 text-sm font-bold text-white focus:outline-none focus:border-[#1EC8FF]"
                      >
                        <option value="">선택</option>
                        {BIRTH_YEARS.map((y) => (
                          <option key={y.value} value={y.value}>
                            {y.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-sm font-extrabold text-[#00E5FF]">
                      <Waves className="w-4 h-4" />
                      내 최애 수영장은?
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={favoritePool}
                      onChange={(e) => setFavoritePool(e.target.value)}
                      placeholder="예: 올림픽수영장 / 물 맑은 동네 스포츠센터"
                      className="w-full rounded-2xl bg-white/[0.05] border border-white/12 px-4 py-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#00E5FF] transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-sm font-extrabold text-[#FF2E93]">
                      <Sparkles className="w-4 h-4" />
                      요즘 수영 외에 빠져 있는 것은?
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={obsession}
                      onChange={(e) => setObsession(e.target.value)}
                      placeholder="예: 러닝, 말차 라떼, 넷플릭스 정주행, 필름카메라..."
                      className="w-full rounded-2xl bg-white/[0.05] border border-white/12 px-4 py-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FF2E93] transition-colors"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="flex items-center gap-1.5 text-sm font-extrabold text-[#FFD600]">
                      <Target className="w-4 h-4" />
                      나의 2027년 목표는?
                    </label>
                    <textarea
                      rows={3}
                      maxLength={150}
                      value={goal2027}
                      onChange={(e) => setGoal2027(e.target.value)}
                      placeholder="예: 접영 50m 완주하기! 그리고 건강하게 갓생 살기"
                      className="w-full rounded-2xl bg-white/[0.05] border border-white/12 px-4 py-3.5 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600] transition-colors resize-none"
                    />
                  </div>
                </div>

                {error && (
                  <div className="rounded-2xl bg-[#FF2E93]/12 border border-[#FF2E93]/40 px-4 py-2.5 text-xs font-semibold text-[#FF7AB8]">
                    ⚠️ {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving || filledCount < 6}
                  className="w-full py-4 rounded-full font-black text-base bg-[#1EC8FF] text-black hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-[0_10px_30px_rgba(30,200,255,0.35)] flex items-center justify-center gap-2"
                >
                  {saving ? (
                    <span className="w-5 h-5 rounded-full border-2 border-black border-t-transparent animate-spin" />
                  ) : (
                    <>
                      {manitoLocked
                        ? "프로필 저장하고 입장하기"
                        : "프로필 저장하고 마니또 뽑기"}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Live Preview Column */}
              <div className="md:col-span-5 flex flex-col items-center gap-3">
                <div className="w-full max-w-[260px]">
                  <FlipMemberCard
                    member={{
                      name: user.name,
                      registered: true,
                      profile_completed: true,
                      mbti: mbti || "MBTI",
                      age: age || "몇년생",
                      favorite_pool: favoritePool || "최애 수영장을 적어주세요",
                      current_obsession: obsession || "요즘 빠진 취미나 관심사는?",
                      goal_2027: goal2027 || "2027년 꼭 이루고 싶은 목표!",
                      card_theme: user.card_theme,
                      is_admin: user.is_admin,
                    }}
                    isMe={true}
                    forceFlipped={previewFlipped}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewFlipped((f) => !f)}
                  className="px-4 py-2 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/12 text-xs font-bold text-zinc-200 flex items-center gap-1.5 transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#1EC8FF]" />
                  카드 {previewFlipped ? "앞면" : "뒷면"} 미리보기
                </button>
              </div>
            </div>
          </motion.div>
        ) : (
          /* ================= STEP 2: MANITO DRAW & REVEAL ================= */
          <motion.div
            key="step-manito"
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 w-full max-w-md mx-auto"
          >
            <div className="rounded-[34px] bg-[#14141C]/95 backdrop-blur-2xl border border-white/15 p-7 sm:p-8 text-center space-y-6 shadow-[0_24px_80px_rgba(0,0,0,0.75)]">
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FFD600]/15 border border-[#FFD600]/40 text-xs font-extrabold text-[#FFD600]">
                STEP 2 / 2 · 2026 송년회 마니또
              </div>

              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-black text-white">
                  {manitoReceiver
                    ? "마니또 배정 완료!"
                    : "당신의 마니또를 뽑아보세요"}
                </h1>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  {manitoReceiver
                    ? "송년회 당일에 이 분에게 선물을 준비해 주세요! 🤫"
                    : `${ALLOWED_MEMBERS.length}명 전원 중복 없이 랜덤으로 1명씩 배정됩니다.`}
                </p>
              </div>

              {/* Slot / Reveal Card */}
              <div
                className={`relative rounded-[28px] p-8 border transition-all overflow-hidden ${
                  manitoReceiver
                    ? "bg-gradient-to-br from-[#2B8CFF] via-[#1EC8FF] to-[#072A45] border-white/30 shadow-[0_18px_50px_rgba(30,200,255,0.4)]"
                    : "bg-gradient-to-br from-white/[0.07] to-white/[0.02] border-white/15"
                }`}
              >
                <div className="flex flex-col items-center justify-center gap-3 min-h-[140px]">
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
                      manitoReceiver ? "bg-black/25 text-white" : "bg-[#FFD600]/15 text-[#FFD600]"
                    }`}
                  >
                    <Gift className={`w-7 h-7 ${manitoDrawing ? "animate-bounce" : ""}`} />
                  </div>

                  {manitoReceiver ? (
                    <motion.div
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 260, damping: 16 }}
                      className="space-y-1"
                    >
                      <p className="text-xs font-extrabold text-white/85">
                        내가 선물을 줄 마니또
                      </p>
                      <p className="text-4xl sm:text-5xl font-black text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.3)]">
                        {manitoReceiver}
                      </p>
                    </motion.div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-zinc-400">
                        {manitoDrawing ? "두구두구... 배정 중!" : "주변 사람 주의!"}
                      </p>
                      <p className="text-4xl font-black text-white tracking-tight">
                        {slotName}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {manitoError && (
                <p className="text-xs font-bold text-[#FF7AB8]">⚠️ {manitoError}</p>
              )}

              <div className="text-[11px] bg-white/[0.04] border border-white/10 rounded-xl px-3 py-2 leading-relaxed space-y-1">
                <p className="text-zinc-400">
                  ※ 송년회 참석자가 변동되는 경우, 일부 인원은 마니또가 변경될 수 있어요.
                </p>
                <p className="font-extrabold text-[#FFD600] flex items-center justify-center gap-1">
                  <Gift className="w-3 h-3" />
                  선물 예산은 2만원 내외예요
                </p>
              </div>

              {!manitoReceiver ? (
                <button
                  type="button"
                  disabled={manitoDrawing}
                  onClick={handleDrawManito}
                  className="w-full py-4 rounded-full bg-[#FFD600] text-black font-black text-base hover:brightness-110 active:scale-[0.98] disabled:opacity-50 transition-all shadow-[0_10px_30px_rgba(255,214,0,0.35)] flex items-center justify-center gap-2"
                >
                  <Gift className="w-5 h-5" />
                  {manitoDrawing ? "랜덤 배정 중..." : "내 마니또 확인하기"}
                </button>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => router.replace(withInstallQuery("/home"))}
                    className="w-full py-4 rounded-full bg-[#1EC8FF] text-black font-black text-base hover:brightness-110 active:scale-[0.98] transition-all shadow-[0_10px_30px_rgba(30,200,255,0.35)] flex items-center justify-center gap-2"
                  >
                    2026 SPLASH 입장하기
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="text-[11px] text-zinc-500">
                    메인 화면에서도 언제든 다시 확인할 수 있어요.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {user.pin_reset_required && (
        <ForcePinResetModal
          userName={user.name}
          onComplete={(updated) => {
            setUser((prev) =>
              updated
                ? updated
                : prev
                ? { ...prev, pin_reset_required: false }
                : prev
            );
          }}
        />
      )}
    </main>
  );
}
