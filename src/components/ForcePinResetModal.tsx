"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { KeyRound, ShieldCheck } from "lucide-react";
import { PinInput } from "@/components/PinInput";
import type { PublicUser } from "@/lib/types";

interface ForcePinResetModalProps {
  userName: string;
  onComplete: (updatedUser?: PublicUser) => void;
}

export function ForcePinResetModal({
  userName,
  onComplete,
}: ForcePinResetModalProps) {
  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const matchState: "idle" | "match" | "mismatch" =
    confirmNewPin.length === 0
      ? "idle"
      : confirmNewPin.length === 4 && newPin === confirmNewPin
      ? "match"
      : confirmNewPin.length === 4
      ? "mismatch"
      : "idle";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!/^\d{4}$/.test(newPin)) {
      setError("새 비밀번호는 숫자 4자리로 입력해 주세요.");
      return;
    }
    if (newPin === "0000") {
      setError("임시 비밀번호(0000) 외의 숫자 4자리를 설정해 주세요!");
      return;
    }
    if (newPin !== confirmNewPin) {
      setError("새 비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPin, confirmNewPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "비밀번호 재설정에 실패했습니다.");
        return;
      }
      onComplete(data.user);
    } catch {
      setError("네트워크 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/85 backdrop-blur-lg flex items-center justify-center p-4">
      <motion.div
        initial={{ scale: 0.94, opacity: 0, y: 12 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        className="w-full max-w-sm rounded-[32px] bg-[#14141A] border border-[#FFD600]/40 p-6 shadow-[0_24px_80px_rgba(0,0,0,0.85)] space-y-5"
      >
        <div className="text-center space-y-2">
          <div className="w-13 h-13 mx-auto rounded-2xl bg-[#FFD600]/15 border border-[#FFD600]/40 flex items-center justify-center text-[#FFD600]">
            <KeyRound className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-black text-white">
            새 비밀번호 재설정
          </h2>
          <p className="text-xs text-zinc-400 leading-relaxed">
            <strong className="text-white">{userName}</strong>님의 비밀번호가 초기화되었어요.
            <br />
            앞으로 사용할 숫자 4자리 비밀번호를 새로 설정해 주세요!
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <PinInput
            label="새 비밀번호 4자리"
            value={newPin}
            onChange={setNewPin}
            autoFocus
          />
          <PinInput
            label="새 비밀번호 한 번 더 입력"
            value={confirmNewPin}
            onChange={setConfirmNewPin}
            matchState={matchState}
          />

          {error && (
            <div className="rounded-2xl bg-[#FF2E93]/15 border border-[#FF2E93]/40 px-3.5 py-2.5 text-xs font-bold text-[#FF8EC4] text-center">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || newPin.length !== 4 || confirmNewPin.length !== 4}
            className="w-full py-3.5 rounded-full bg-[#1EC8FF] text-black font-black text-sm flex items-center justify-center gap-1.5 shadow-[0_8px_28px_rgba(30,200,255,0.35)] hover:brightness-110 active:scale-[0.98] disabled:opacity-40 transition-all"
          >
            <ShieldCheck className="w-4 h-4" />
            {saving ? "저장 중..." : "새 비밀번호 저장하고 입장"}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
