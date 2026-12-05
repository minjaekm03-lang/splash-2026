"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Dices,
  Lock,
  RotateCw,
  Sparkles,
  Target,
  User,
  Waves,
} from "lucide-react";
import { FlipMemberCard } from "@/components/FlipMemberCard";
import { ADJECTIVES, ANIMALS, BIRTH_YEARS } from "@/lib/constants";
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
  const [nickname, setNickname] = useState("");
  const [mbti, setMbti] = useState("");
  const [age, setAge] = useState("");
  const [favoritePool, setFavoritePool] = useState("");
  const [obsession, setObsession] = useState("");
  const [goal2027, setGoal2027] = useState("");
  const [previewFlipped, setPreviewFlipped] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!data.user) {
          router.replace("/");
          return;
        }
        if (data.user.profile_completed) {
          router.replace("/home");
          return;
        }
        setUser(data.user);
        setNickname(data.user.nickname || "");
      })
      .catch(() => router.replace("/"));
  }, [router]);

  const handleRandomNickname = () => {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
    setNickname(`${adj} ${animal.name}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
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
      router.replace("/home");
    } catch {
      setError("네트워크 오류가 발생했습니다.");
      setSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0B0B0E]">
        <div className="w-9 h-9 rounded-full border-2 border-[#1ED760] border-t-transparent animate-spin" />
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
    <main className="relative min-h-screen bg-[#0B0B0E] noise-overlay px-4 py-8 sm:py-12 overflow-hidden">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute -top-20 right-0 w-80 h-80 rounded-full bg-[#00E5FF]/20 blur-[120px]" />
        <div className="absolute bottom-0 -left-20 w-96 h-96 rounded-full bg-[#1ED760]/18 blur-[130px]" />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto space-y-6">
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-2.5"
        >
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            환영해요, <span className="text-[#1ED760]">{user.name}</span>님!
          </h1>
          <p className="text-sm text-zinc-400 max-w-md mx-auto">
            익명 닉네임과 내 프로필 카드를 완성해야 입장할 수 있어요.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Form Column */}
          <motion.form
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            onSubmit={handleSubmit}
            className="md:col-span-7 rounded-[30px] bg-[#14141A]/95 border border-white/12 p-6 space-y-5 shadow-2xl"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-zinc-400">프로필 완성도</span>
                <span className="text-[#1ED760]">{filledCount} / 6</span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      i < filledCount ? "bg-[#1ED760]" : "bg-white/10"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-4">
              {/* Anonymous Nickname (Customizable once, locked permanently after save) */}
              <div className="rounded-2xl bg-white/[0.04] border border-white/12 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-sm font-extrabold text-white flex items-center gap-1.5">
                    <span>{user.nickname_emoji}</span>
                    <span>익명 닉네임 설정</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleRandomNickname}
                    className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-bold text-zinc-200 flex items-center gap-1 transition-colors"
                  >
                    <Dices className="w-3.5 h-3.5 text-[#1ED760]" />
                    랜덤 추천
                  </button>
                </div>

                <input
                  type="text"
                  maxLength={14}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="익명 게시판·쪽지에서 쓸 닉네임 (2~14자)"
                  className="w-full rounded-xl bg-black/40 border border-white/15 px-3.5 py-3 text-sm font-bold text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#1ED760]"
                />

                <p className="text-[11px] font-semibold text-[#FFD600] flex items-center gap-1">
                  <Lock className="w-3 h-3 shrink-0" />
                  기본값을 그대로 쓰거나 직접 정할 수 있어요. 한 번 확정하면 변경 불가!
                </p>
              </div>

              {/* MBTI + Birth Year Row */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="flex items-center gap-1.5 text-sm font-extrabold text-[#1ED760]">
                    <User className="w-4 h-4" />
                    MBTI
                  </label>
                  <select
                    value={mbti}
                    onChange={(e) => setMbti(e.target.value)}
                    className="w-full rounded-2xl bg-[#1C1C26] border border-white/12 px-3.5 py-3.5 text-sm font-bold text-white focus:outline-none focus:border-[#1ED760]"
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
                  <label className="flex items-center gap-1.5 text-sm font-extrabold text-[#1ED760]">
                    출생연도 (몇년생)
                  </label>
                  <select
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    className="w-full rounded-2xl bg-[#1C1C26] border border-white/12 px-3.5 py-3.5 text-sm font-bold text-white focus:outline-none focus:border-[#1ED760]"
                  >
                    <option value="">몇년생 선택</option>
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
              className="w-full py-4 rounded-full font-black text-base bg-[#1ED760] text-black hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-[0_10px_30px_rgba(30,215,96,0.35)] flex items-center justify-center gap-2"
            >
              {saving ? (
                <span className="w-5 h-5 rounded-full border-2 border-black border-t-transparent animate-spin" />
              ) : (
                <>
                  닉네임 확정 & 프로필 카드 완성하기
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </motion.form>

          {/* Live Preview Column */}
          <motion.div
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            className="md:col-span-5 flex flex-col items-center gap-3"
          >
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
              <RotateCw className="w-3.5 h-3.5 text-[#1ED760]" />
              카드 {previewFlipped ? "앞면" : "뒷면"} 미리보기
            </button>
          </motion.div>
        </div>
      </div>
    </main>
  );
}
