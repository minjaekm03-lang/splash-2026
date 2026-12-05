"use client";

import React, { useMemo } from "react";
import { CalendarPlus, ExternalLink, MapPin } from "lucide-react";
import { APP_URL, PARTY_EVENT } from "@/lib/constants";

function getDDayBadge(): { label: string; isToday: boolean; isPast: boolean } {
  const now = new Date();
  // Compare dates in KST (UTC+9)
  const kstOffsetMs = 9 * 60 * 60 * 1000;
  const nowKst = new Date(now.getTime() + kstOffsetMs);
  const todayUtcMidnight = Date.UTC(
    nowKst.getUTCFullYear(),
    nowKst.getUTCMonth(),
    nowKst.getUTCDate()
  );
  const eventUtcMidnight = Date.UTC(
    PARTY_EVENT.year,
    PARTY_EVENT.month - 1,
    PARTY_EVENT.day
  );
  const diffDays = Math.round(
    (eventUtcMidnight - todayUtcMidnight) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 0) return { label: "D-DAY 🎉", isToday: true, isPast: false };
  if (diffDays > 0) return { label: `D-${diffDays}`, isToday: false, isPast: false };
  return { label: `D+${Math.abs(diffDays)}`, isToday: false, isPast: true };
}

function downloadPartyCalendar() {
  // 2026-12-18 19:30 KST = 20261218T103000Z, 23:00 KST = 20261218T140000Z
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//2026 SPLASH//Swim Club Year-End//KO",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    "UID:splash-2026-year-end@splash-2026-woad.vercel.app",
    "DTSTAMP:20261205T000000Z",
    "DTSTART:20261218T103000Z",
    "DTEND:20261218T140000Z",
    `SUMMARY:${PARTY_EVENT.title}`,
    `LOCATION:${PARTY_EVENT.venueFull}`,
    `DESCRIPTION:2026 수영모임 송년회 어워즈!\\n장소: ${PARTY_EVENT.venueFull}\\n네이버지도: ${PARTY_EVENT.naverMapUrl}\\n앱 바로가기: ${APP_URL}`,
    `URL:${APP_URL}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "2026-SPLASH-송년회.ics";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PartyInfoBanner() {
  const dday = useMemo(() => getDDayBadge(), []);

  return (
    <div className="rounded-[22px] bg-[#14141C] border border-white/12 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-[0_10px_28px_rgba(0,0,0,0.45)]">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`px-3 py-1.5 rounded-xl font-display text-xs sm:text-sm font-black tracking-wide shrink-0 ${
            dday.isToday
              ? "bg-[#FFD600] text-black shadow-[0_0_16px_rgba(255,214,0,0.5)]"
              : "bg-[#1ED760]/18 border border-[#1ED760]/45 text-[#1ED760]"
          }`}
        >
          {dday.label}
        </div>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-black text-white leading-snug truncate">
            {PARTY_EVENT.dateLabel}
          </div>
          <div className="text-[11px] sm:text-xs font-semibold text-zinc-400 flex items-center gap-1 mt-0.5 truncate">
            <MapPin className="w-3 h-3 text-[#03C75A] shrink-0" />
            <span className="text-zinc-200 font-bold">{PARTY_EVENT.venueName}</span>
            <span>({PARTY_EVENT.venueSub})</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <a
          href={PARTY_EVENT.naverMapUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 sm:flex-none px-3.5 py-2 rounded-full bg-[#03C75A] hover:brightness-110 active:scale-95 text-black font-black text-xs inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shadow-[0_6px_18px_rgba(3,199,90,0.28)]"
        >
          <MapPin className="w-3.5 h-3.5" />
          네이버지도
          <ExternalLink className="w-3 h-3 opacity-75" />
        </a>
        <button
          type="button"
          onClick={downloadPartyCalendar}
          className="flex-1 sm:flex-none px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] active:scale-95 border border-white/15 text-zinc-100 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap"
        >
          <CalendarPlus className="w-3.5 h-3.5 text-[#00E5FF]" />
          캘린더 저장
        </button>
      </div>
    </div>
  );
}
