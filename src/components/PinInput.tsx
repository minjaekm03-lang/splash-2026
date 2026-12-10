"use client";

import React, { useRef } from "react";

interface PinInputProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  helper?: string;
  matchState?: "idle" | "match" | "mismatch";
  autoFocus?: boolean;
}

export function PinInput({
  label,
  value,
  onChange,
  helper,
  matchState = "idle",
  autoFocus = false,
}: PinInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
    onChange(digits);
  };

  const borderClass =
    matchState === "match"
      ? "border-[#1EC8FF] bg-[#1EC8FF]/10 shadow-[0_0_16px_rgba(30,200,255,0.2)]"
      : matchState === "mismatch"
      ? "border-[#FF2E93] bg-[#FF2E93]/10"
      : "border-white/15 bg-white/[0.04]";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold tracking-wide text-zinc-300 uppercase">
          {label}
        </label>
        {helper && (
          <span
            className={`text-xs font-medium ${
              matchState === "match"
                ? "text-[#1EC8FF]"
                : matchState === "mismatch"
                ? "text-[#FF2E93]"
                : "text-zinc-500"
            }`}
          >
            {helper}
          </span>
        )}
      </div>

      <div
        onClick={() => inputRef.current?.focus()}
        className="relative grid grid-cols-4 gap-2.5 cursor-text"
      >
        <input
          ref={inputRef}
          type="password"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={4}
          autoFocus={autoFocus}
          value={value}
          onChange={handleChange}
          aria-label={label}
          className="absolute inset-0 w-full h-full opacity-0 cursor-text z-10"
        />

        {[0, 1, 2, 3].map((idx) => {
          const filled = idx < value.length;
          const active = idx === value.length;
          return (
            <div
              key={idx}
              className={`h-14 rounded-2xl border-2 flex items-center justify-center transition-all duration-200 ${
                active
                  ? "border-[#1EC8FF] bg-[#1EC8FF]/10 scale-[1.03] shadow-[0_0_20px_rgba(30,200,255,0.25)]"
                  : borderClass
              }`}
            >
              {filled ? (
                <div className="w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.85)]" />
              ) : (
                <div className="w-2 h-2 rounded-full bg-white/15" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
