"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  Gift,
  KeyRound,
  Lock,
  Plus,
  Presentation,
  RotateCcw,
  ShieldAlert,
  Shuffle,
  Trash2,
  Unlock,
  Users,
} from "lucide-react";
import { ALLOWED_MEMBERS, APP_URL, PARTY_EVENT } from "@/lib/constants";
import { scrollAppToTop } from "@/lib/appScroll";
import type { AdminNotice, AppSettings, BugReport, CastingCard, CastingMetaEntry, QuestionRecord } from "@/lib/types";
import type { OverallStanding } from "@/lib/overallStandings";

interface AdminMemberStatus {
  name: string;
  userId: string | null;
  registered: boolean;
  isAdmin: boolean;
  profile_completed: boolean;
  votes_completed: number;
  total_questions: number;
}

interface AdminPostItem {
  id: string;
  title: string;
  author_nickname: string;
  author_emoji: string;
  like_count: number;
  created_at: string;
}

interface AdminOverview {
  settings: AppSettings;
  storageMode: "supabase" | "local";
  stats: {
    totalMembers: number;
    registeredCount: number;
    profileCompletedCount: number;
    fullVotersCount: number;
    totalVotesCount: number;
    totalPostsCount: number;
  };
  memberStatuses: AdminMemberStatus[];
  questions: QuestionRecord[];
  posts: AdminPostItem[];
}

/** 관리자 화면 상단 탭 — 긴 스크롤 대신 네 묶음으로 나눠 바로 오간다. */
type AdminTab = "control" | "members" | "awards" | "community";

const ADMIN_TABS: readonly { key: AdminTab; label: string }[] = [
  { key: "control", label: "운영" },
  { key: "members", label: "참여·투표" },
  { key: "awards", label: "어워즈" },
  { key: "community", label: "마니또·글" },
] as const;

function isAdminTab(value: string | null): value is AdminTab {
  return (
    value === "control" ||
    value === "members" ||
    value === "awards" ||
    value === "community"
  );
}

export default function AdminPage() {
  const router = useRouter();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminTab>("control");

  // Add question form
  const [newQuestionText, setNewQuestionText] = useState("");
  const [newQuestionTag, setNewQuestionTag] = useState("SPECIAL AWARD");
  const [newQuestionType, setNewQuestionType] = useState<"member" | "free">("member");

  // Manito admin state (attendee toggles + smart minimal-change report + spoiler-hidden table)
  const [attendingPool, setAttendingPool] = useState<string[]>([]);
  const [savedPool, setSavedPool] = useState<string[]>([]);
  const [manitoChangeReport, setManitoChangeReport] = useState<{
    changedExisting: string[];
    addedMembers: string[];
    removedMembers: string[];
  } | null>(null);
  const [showManitoTable, setShowManitoTable] = useState(false);
  const [manitoList, setManitoList] = useState<
    { giver_name: string; receiver_name: string; revealed: boolean }[]
  >([]);

  // Casting board (Q7) poster/matching metadata
  const [castingCards, setCastingCards] = useState<CastingCard[]>([]);
  const [castingDraft, setCastingDraft] = useState<Record<string, CastingMetaEntry>>({});
  const [castingLoaded, setCastingLoaded] = useState(false);

  // Final overall standings (after Q12) custom one-line summaries
  const [finaleStandings, setFinaleStandings] = useState<OverallStanding[]>([]);
  const [finaleSummarySaved, setFinaleSummarySaved] = useState<Record<string, string>>({});
  const [finaleSummaryDraft, setFinaleSummaryDraft] = useState<Record<string, string>>({});
  const [finaleLoaded, setFinaleLoaded] = useState(false);

  // 모임원 공지 — 올리면 모든 모임원의 홈 상단 종(🔔) 알림으로 간다
  const [notices, setNotices] = useState<AdminNotice[]>([]);
  const [noticeTitle, setNoticeTitle] = useState("");
  const [noticeContent, setNoticeContent] = useState("");
  const [noticeBusy, setNoticeBusy] = useState(false);

  // 모임원 오류 신고 — 홈의 `오류 신고` 카드로 들어온다 (관리자만 본다)
  const [bugReports, setBugReports] = useState<BugReport[]>([]);
  const [bugBusy, setBugBusy] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3500);
  };

  const loadCastingCards = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/casting", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setCastingCards((data.cards || []) as CastingCard[]);
        setCastingDraft({});
      }
    } catch {
      // 캐스팅 카드가 없어도 관리자 화면의 다른 기능은 그대로 쓸 수 있다.
    } finally {
      setCastingLoaded(true);
    }
  }, []);

  const loadFinaleSummaries = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/finale-summaries", {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setFinaleStandings((data.standings || []) as OverallStanding[]);
        setFinaleSummarySaved((data.summaries || {}) as Record<string, string>);
        setFinaleSummaryDraft({});
      }
    } catch {
      // 한 줄 총평을 못 불러와도 관리자 화면의 다른 기능은 그대로 쓸 수 있다.
    } finally {
      setFinaleLoaded(true);
    }
  }, []);

  const loadNotices = useCallback(async () => {
    try {
      const res = await fetch("/api/notices", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setNotices((data.notices || []) as AdminNotice[]);
      }
    } catch {
      // 공지를 못 불러와도 관리자 화면의 다른 기능은 그대로 쓴다
    }
  }, []);

  const handleCreateNotice = async () => {
    if (!noticeContent.trim() || noticeBusy) return;
    setNoticeBusy(true);
    try {
      const res = await fetch("/api/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: noticeTitle.trim(),
          content: noticeContent.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "공지를 올리지 못했습니다.");
        return;
      }
      setNoticeTitle("");
      setNoticeContent("");
      await loadNotices();
      showToast("📢 모임원 공지 알림을 올렸어요! 상단 종에 바로 표시됩니다.");
    } finally {
      setNoticeBusy(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    if (!confirm("이 공지를 지울까요? 모임원 알림에서도 사라집니다.")) return;
    setNoticeBusy(true);
    try {
      const res = await fetch("/api/notices", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || "공지를 지우지 못했습니다.");
        return;
      }
      await loadNotices();
      showToast("공지를 지웠어요.");
    } finally {
      setNoticeBusy(false);
    }
  };

  const loadBugReports = useCallback(async () => {
    try {
      const res = await fetch("/api/bug-reports", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setBugReports(Array.isArray(data.reports) ? (data.reports as BugReport[]) : []);
      }
    } catch {
      // 신고 목록을 못 불러와도 관리자 화면의 다른 기능은 그대로 쓴다
    }
  }, []);

  const handleToggleBugReport = async (report: BugReport) => {
    if (bugBusy) return;
    setBugBusy(true);
    try {
      const nextStatus = report.status === "open" ? "resolved" : "open";
      const res = await fetch("/api/bug-reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: report.id, status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "처리 상태를 바꾸지 못했습니다.");
        return;
      }
      await loadBugReports();
      showToast(
        nextStatus === "resolved"
          ? "✅ 해결 완료로 표시했어요. 종 알림에서 사라집니다."
          : "앱 오류 신고를 다시 열었어요."
      );
    } finally {
      setBugBusy(false);
    }
  };

  const handleDeleteBugReport = async (id: string) => {
    if (!confirm("이 앱 오류 신고를 지울까요? 되돌릴 수 없어요.")) return;
    setBugBusy(true);
    try {
      const res = await fetch("/api/bug-reports", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || "신고를 지우지 못했습니다.");
        return;
      }
      await loadBugReports();
      showToast("앱 오류 신고를 지웠어요.");
    } finally {
      setBugBusy(false);
    }
  };

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.status === 401) {
        router.replace("/");
        return;
      }
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      if (res.ok) {
        setData(await res.json());
      }
      const mRes = await fetch("/api/admin/manito", { cache: "no-store" });
      if (mRes.ok) {
        const mData = await mRes.json();
        const currentParticipants: string[] = mData.participants || [];
        setAttendingPool(currentParticipants);
        setSavedPool(currentParticipants);
      }
      await loadCastingCards();
      await loadFinaleSummaries();
      await loadNotices();
      await loadBugReports();
    } finally {
      setLoading(false);
    }
  }, [router, loadCastingCards, loadFinaleSummaries, loadNotices, loadBugReports]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // ?tab=members 처럼 주소로 바로 그 탭을 열 수 있게 한다 (기본값: 운영).
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    if (isAdminTab(fromUrl)) setAdminTab(fromUrl);
  }, []);

  const selectTab = (tab: AdminTab) => {
    setAdminTab(tab);
    scrollAppToTop();
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url.toString());
  };

  const castingValue = (card: CastingCard, field: keyof CastingMetaEntry) =>
    castingDraft[card.key]?.[field] ?? card[field] ?? "";

  const setCastingValue = (
    card: CastingCard,
    field: keyof CastingMetaEntry,
    value: string
  ) => {
    setCastingDraft((prev) => ({
      ...prev,
      [card.key]: {
        matchedName: prev[card.key]?.matchedName ?? card.matchedName ?? "",
        workTitle: prev[card.key]?.workTitle ?? card.workTitle ?? "",
        kindLabel: prev[card.key]?.kindLabel ?? card.kindLabel ?? "",
        imageUrl: prev[card.key]?.imageUrl ?? card.imageUrl ?? "",
        [field]: value,
      },
    }));
  };

  const handleSaveCasting = async () => {
    if (castingCards.length === 0) return;
    setBusy(true);
    try {
      const entries: Record<string, CastingMetaEntry> = {};
      for (const card of castingCards) {
        entries[card.key] = {
          matchedName: castingValue(card, "matchedName"),
          workTitle: castingValue(card, "workTitle"),
          kindLabel: castingValue(card, "kindLabel"),
          imageUrl: castingValue(card, "imageUrl"),
        };
      }
      const res = await fetch("/api/admin/casting", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "캐스팅 정보를 저장하지 못했습니다.");
        return;
      }
      showToast("🎬 캐스팅 보드에 저장했어요! 발표화면 카드에 바로 반영됩니다.");
      await loadCastingCards();
    } finally {
      setBusy(false);
    }
  };

  const finaleSummaryValue = (name: string) =>
    finaleSummaryDraft[name] ?? finaleSummarySaved[name] ?? "";

  const handleSaveFinaleSummaries = async () => {
    if (finaleStandings.length === 0) return;
    setBusy(true);
    try {
      const entries: Record<string, string> = {};
      for (const member of finaleStandings) {
        entries[member.name] = finaleSummaryValue(member.name);
      }
      const res = await fetch("/api/admin/finale-summaries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error || "한 줄 총평을 저장하지 못했습니다.");
        return;
      }
      showToast("✨ 최종 순위 한 줄 총평을 저장했어요! 발표화면·결과 탭에 바로 반영됩니다.");
      await loadFinaleSummaries();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSetting = async (
    key:
      | "awards_open"
      | "voting_closed"
      | "results_revealed"
      | "rolling_papers_revealed"
      | "minigames_open",
    value: boolean
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      if (res.ok) {
        await loadOverview();
        if (key === "awards_open") {
          showToast(
            value
              ? "🏆 모든 멤버에게 어워즈 투표가 오픈되었습니다!"
              : "🔒 어워즈 투표를 다시 비공개(운영진 전용)로 잠갔습니다."
          );
        } else if (key === "minigames_open") {
          showToast(
            value
              ? "🍻 모든 멤버에게 미니게임 팩이 공개되었습니다!"
              : "🔒 미니게임 팩을 다시 비공개(운영진 전용)로 잠갔습니다."
          );
        } else if (key === "voting_closed") {
          showToast(value ? "🔒 투표가 마감되었습니다!" : "🔓 투표가 다시 열렸습니다!");
        } else if (key === "results_revealed") {
          showToast(
            value
              ? "🎉 모든 멤버에게 어워즈 결과가 공개되었습니다!"
              : "🙈 어워즈 결과를 다시 비공개로 전환했습니다."
          );
        } else {
          showToast(
            value
              ? "📝 모든 멤버의 롤링페이퍼가 전체 공개되었습니다!"
              : "🔒 롤링페이퍼를 다시 자물쇠 비공개로 전환했습니다."
          );
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResetPin = async (member: AdminMemberStatus) => {
    if (!member.userId) return;
    const customPin = window.prompt(
      `${member.name}님의 임시 비밀번호(숫자 4자리)를 입력하세요.\n그냥 확인을 누르면 '0000'으로 초기화되며, 다음 로그인 시 본인이 새 비밀번호를 재설정하게 됩니다.`,
      "0000"
    );
    if (customPin === null) return;
    const cleanPin = customPin.trim() || "0000";
    if (!/^\d{4}$/.test(cleanPin)) {
      showToast("⚠️ 비밀번호는 숫자 4자리로 입력해야 합니다.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/reset-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: member.userId, newPin: cleanPin }),
      });
      if (res.ok) {
        showToast(
          `🔑 ${member.name}님의 비밀번호가 '${cleanPin}'(으)로 초기화되었어요! 로그인 시 새 비밀번호 재설정이 안내됩니다.`
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuestionText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: newQuestionText.trim(),
          tag: newQuestionTag.trim() || "SPECIAL AWARD",
          question_type: newQuestionType,
        }),
      });
      if (res.ok) {
        setNewQuestionText("");
        showToast("✨ 새 질문이 추가되었습니다!");
        await loadOverview();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteQuestion = async (q: QuestionRecord) => {
    if (!confirm(`"${q.text}" 질문을 삭제할까요? 관련 투표 응답도 함께 삭제됩니다.`)) {
      return;
    }
    const res = await fetch("/api/admin/questions", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: q.id }),
    });
    if (res.ok) {
      showToast("질문이 삭제되었습니다.");
      await loadOverview();
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!confirm("이 익명 게시글을 삭제할까요?")) return;
    const res = await fetch(`/api/posts/${postId}`, { method: "DELETE" });
    if (res.ok) {
      showToast("게시글이 삭제되었습니다.");
      await loadOverview();
    }
  };

  const toggleAttendee = (memberName: string) => {
    setAttendingPool((prev) =>
      prev.includes(memberName)
        ? prev.filter((n) => n !== memberName)
        : [...prev, memberName]
    );
  };

  const poolChanged =
    attendingPool.length !== savedPool.length ||
    attendingPool.some((n) => !savedPool.includes(n));

  const handleSaveAttendeesSmart = async () => {
    if (attendingPool.length < 2) {
      showToast("⚠️ 마니또 참석자는 최소 2명 이상이어야 합니다.");
      return;
    }
    if (
      !window.confirm(
        `선택한 참석자 ${attendingPool.length}명으로 스마트 최소 변경을 적용할까요?\n\n기존 참석자들의 마니또는 최대한 그대로 유지하고, 필요한 최소 인원(보통 1명)만 바뀝니다!`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/manito", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "smart", participants: attendingPool }),
      });
      const result = await res.json();
      if (res.ok) {
        setAttendingPool(result.participants || attendingPool);
        setSavedPool(result.participants || attendingPool);
        setManitoChangeReport({
          changedExisting: result.changedExisting || [],
          addedMembers: result.addedMembers || [],
          removedMembers: result.removedMembers || [],
        });
        setShowManitoTable(false);
        setManitoList([]);
        showToast(`🎁 ${result.message}`);
      } else {
        showToast(`⚠️ ${result.error || "반영 실패"}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReshuffleManito = async () => {
    if (
      !window.confirm(
        `주의! 현재 참석자 ${savedPool.length}명 전체 마니또를 처음부터 완전히 새로 섞을까요?\n(이미 확인한 사람들도 전원 새 마니또로 바뀝니다)`
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/manito", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "reshuffle", participants: savedPool }),
      });
      const result = await res.json();
      if (res.ok) {
        setManitoChangeReport(null);
        showToast(`🎁 ${result.message}`);
        setShowManitoTable(false);
        setManitoList([]);
      } else {
        showToast(`⚠️ ${result.error || "재배정 실패"}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleManitoReveal = async (next: boolean) => {
    const okToChange = window.confirm(
      next
        ? "지금 모든 멤버에게 마니또를 공개할까요?\n\n공개하면 각자 메인 화면에서 '내 마니또 확인하기'를 눌러 볼 수 있어요."
        : "마니또를 다시 비공개로 전환할까요?\n\n멤버 화면에서 마니또 확인 버튼이 사라집니다. (배정 자체는 그대로 유지)"
    );
    if (!okToChange) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/manito", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manito_revealed: next }),
      });
      const result = await res.json();
      if (res.ok) {
        showToast(
          result.message ||
            (next
              ? "🔓 마니또를 공개했어요!"
              : "🔒 마니또를 다시 비공개로 전환했어요.")
        );
        await loadOverview();
      } else {
        showToast(`⚠️ ${result.error || "마니또 공개 상태 변경 실패"}`);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleToggleManitoTable = async () => {
    if (showManitoTable) {
      setShowManitoTable(false);
      return;
    }
    if (!window.confirm("주의! 내 마니또가 누구인지 스포당할 수 있어요. 그래도 볼까요?")) {
      return;
    }
    const res = await fetch("/api/admin/manito", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setManitoList(data.assignments || []);
      setShowManitoTable(true);
    }
  };

  const handleResetData = async (scope: "activity" | "full") => {
    const confirmText =
      scope === "full"
        ? "정말 [전체 초기화]를 진행할까요?\n\n김민재(관리자) 계정과 12개 질문만 남고,\n테스트 회원·투표·게시판·롤링페이퍼·익명쪽지가 전부 삭제됩니다!"
        : "정말 [활동 데이터만 초기화]를 진행할까요?\n\n가입된 회원은 그대로 두고,\n투표·게시판·롤링페이퍼·익명쪽지만 전부 삭제됩니다!";

    if (!window.confirm(confirmText)) return;
    if (scope === "full") {
      const check = window.prompt('실수 방지를 위해 "초기화"라고 입력해 주세요:');
      if (check?.trim() !== "초기화") {
        showToast("초기화가 취소되었습니다.");
        return;
      }
    }

    setBusy(true);
    try {
      const res = await fetch("/api/admin/reset-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope }),
      });
      const result = await res.json();
      if (res.ok) {
        showToast(`🧹 ${result.message}`);
        await loadOverview();
      } else {
        showToast(`⚠️ ${result.error || "초기화 실패"}`);
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[100dvh] bg-[#0B0B0E] flex items-center justify-center">
        <div className="w-9 h-9 rounded-full border-2 border-[#FFD600] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (forbidden || !data) {
    return (
      <div className="min-h-[100dvh] bg-[#0B0B0E] flex flex-col items-center justify-center px-4 text-center space-y-4">
        <div className="w-16 h-16 rounded-3xl bg-[#FF2E93]/15 border border-[#FF2E93]/40 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8 text-[#FF2E93]" />
        </div>
        <h1 className="text-2xl font-black text-white">관리자 전용 페이지</h1>
        <p className="text-sm text-zinc-400">
          이 페이지는 관리자(김민재) 계정으로만 접근할 수 있어요.
        </p>
        <Link
          href="/home"
          className="px-6 py-3 rounded-full bg-white text-black font-black text-sm"
        >
          메인으로 돌아가기
        </Link>
      </div>
    );
  }

  const { settings, stats, memberStatuses, questions, posts, storageMode } = data;

  // 투표 완료 = 질문이 있고 모든 질문에 답한 사람 / 미완료 = 나머지(미가입 포함)
  const isFullyVoted = (m: AdminMemberStatus) =>
    m.total_questions > 0 && m.votes_completed >= m.total_questions;
  const completedMembers = memberStatuses.filter(isFullyVoted);
  const incompleteMembers = memberStatuses
    .filter((m) => !isFullyVoted(m))
    // 가입해서 투표 중인 사람을 먼저, 그 안에서는 마감이 가까운(많이 한) 순서로
    .sort(
      (a, b) =>
        Number(b.registered) - Number(a.registered) ||
        b.votes_completed - a.votes_completed
    );
  const voteProgressPct = Math.round(
    (completedMembers.length / Math.max(1, ALLOWED_MEMBERS.length)) * 100
  );

  return (
    <div className="min-h-[100dvh] bg-[#0B0B0E] noise-overlay text-white pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0B0B0E]/85 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link
            href="/home"
            className="inline-flex items-center gap-1.5 text-sm font-bold text-zinc-300 hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            라운지로
          </Link>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-[#FFD600] text-black text-[11px] font-black">
              ADMIN · 김민재
            </span>
            <span
              className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                storageMode === "supabase"
                  ? "bg-[#1EC8FF]/15 border-[#1EC8FF]/40 text-[#1EC8FF]"
                  : "bg-[#00E5FF]/15 border-[#00E5FF]/35 text-[#7CEEFF]"
              }`}
            >
              <Database className="w-3 h-3" />
              {storageMode === "supabase" ? "Supabase 연결됨" : "로컬 프리뷰 DB"}
            </span>
          </div>
        </div>
      </header>

      {/* ==== 탭 바: 긴 스크롤 대신 네 묶음으로 나눈다 ==== */}
      <nav className="sticky top-16 z-20 bg-[#0B0B0E]/85 backdrop-blur-xl border-b border-white/[0.07]">
        <div className="max-w-4xl mx-auto px-4 py-2">
          <div className="grid grid-cols-4 gap-1 rounded-full bg-black/45 border border-white/10 p-1">
            {ADMIN_TABS.map((tab) => {
              const active = adminTab === tab.key;
              const badge =
                tab.key === "members" && incompleteMembers.length > 0
                  ? incompleteMembers.length
                  : null;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => selectTab(tab.key)}
                  aria-current={active ? "page" : undefined}
                  className={`min-w-0 rounded-full py-2 px-1 text-[12px] font-black whitespace-nowrap inline-flex items-center justify-center gap-1 transition-all active:scale-95 ${
                    active
                      ? "bg-[#1EC8FF] text-black shadow-[0_4px_14px_rgba(30,200,255,0.35)]"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <span className="truncate">{tab.label}</span>
                  {badge !== null && (
                    <span
                      className={`shrink-0 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-black inline-flex items-center justify-center ${
                        active ? "bg-black/25 text-black" : "bg-[#FFD600] text-black"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      <main className="max-w-4xl mx-auto px-4 pt-4 space-y-6">
        {/* Toast Banner */}
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="sticky top-[7.5rem] z-20 rounded-2xl bg-[#1EC8FF] text-black px-4 py-3 text-sm font-black shadow-2xl text-center"
          >
            {toast}
          </motion.div>
        )}

        {adminTab === "control" && (
          <>
        {/* ================= 1. PARTY CONTROL CENTER ================= */}
        <section className="rounded-[30px] bg-gradient-to-br from-[#1C1C26] to-[#121218] border border-white/12 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-white">
                송년회 당일 컨트롤 패널
              </h1>
              <p className="text-xs text-zinc-400 mt-1">
                발표 화면 입장 비밀번호: <strong className="text-[#FFD600] font-display">2026</strong> (당일 현장에서 공유!)
              </p>
            </div>

            <Link
              href="/present"
              className="px-5 py-3 rounded-full bg-gradient-to-r from-[#FF2E93] to-[#7B61FF] text-white font-black text-sm flex items-center gap-2 shadow-[0_8px_28px_rgba(255,46,147,0.4)] hover:brightness-110 transition-all"
            >
              <Presentation className="w-4 h-4" />
              당일 발표용 화면 열기
            </Link>
          </div>

          {/* Pre-Launch Visibility Gates: Awards Open & Mini-Games Open */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Awards Open Gate */}
            <div
              className={`rounded-3xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                settings.awards_open
                  ? "bg-[#FFD600]/15 border-[#FFD600]/50"
                  : "bg-white/[0.04] border-white/10"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#FFD600]">OPEN 1 · 사전 공개</div>
                  <h2 className="text-lg font-black text-white mt-0.5">
                    어워즈 투표 공개
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    {settings.awards_open
                      ? "모든 멤버가 어워즈 질문을 보고 투표할 수 있어요!"
                      : "현재 김민재 · 원지영만 열람 가능 (나머지는 비공개 잠금)"}
                  </p>
                </div>
                {settings.awards_open ? (
                  <Unlock className="w-6 h-6 text-[#FFD600] shrink-0" />
                ) : (
                  <Lock className="w-6 h-6 text-zinc-400 shrink-0" />
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleToggleSetting("awards_open", !settings.awards_open)
                }
                className={`w-full py-3 rounded-full font-black text-sm transition-all active:scale-95 ${
                  settings.awards_open
                    ? "bg-white/15 text-white border border-white/20"
                    : "bg-[#FFD600] text-black shadow-[0_6px_20px_rgba(255,214,0,0.35)]"
                }`}
              >
                {settings.awards_open
                  ? "어워즈 다시 비공개로 잠그기"
                  : "🏆 전체 멤버에게 어워즈 오픈"}
              </button>
            </div>

            {/* Mini-Games Open Gate */}
            <div
              className={`rounded-3xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                settings.minigames_open
                  ? "bg-[#FF2E93]/15 border-[#FF2E93]/50"
                  : "bg-white/[0.04] border-white/10"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-[#FF7AB8]">OPEN 2 · 당일 공개</div>
                  <h2 className="text-lg font-black text-white mt-0.5">
                    미니게임 팩 공개
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    {settings.minigames_open
                      ? "모든 멤버가 진실·원샷 / 폭탄 / 라이어 게임을 플레이할 수 있어요!"
                      : "현재 김민재 · 원지영만 열람 가능 (구체적인 질문 비공개 잠금)"}
                  </p>
                </div>
                {settings.minigames_open ? (
                  <Unlock className="w-6 h-6 text-[#FF7AB8] shrink-0" />
                ) : (
                  <Lock className="w-6 h-6 text-zinc-400 shrink-0" />
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleToggleSetting("minigames_open", !settings.minigames_open)
                }
                className={`w-full py-3 rounded-full font-black text-sm transition-all active:scale-95 ${
                  settings.minigames_open
                    ? "bg-white/15 text-white border border-white/20"
                    : "bg-[#FF2E93] text-white shadow-[0_6px_20px_rgba(255,46,147,0.35)]"
                }`}
              >
                {settings.minigames_open
                  ? "미니게임 다시 비공개로 잠그기"
                  : "🍻 전체 멤버에게 미니게임 공개"}
              </button>
            </div>
          </div>

          {/* Primary Switches: Voting Close, Results Reveal & Rolling Paper Reveal */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* Voting Close Button */}
            <div
              className={`rounded-3xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                settings.voting_closed
                  ? "bg-[#FF2E93]/15 border-[#FF2E93]/50"
                  : "bg-white/[0.04] border-white/10"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-zinc-400">STEP 1</div>
                  <h2 className="text-lg font-black text-white mt-0.5">
                    투표 마감 상태
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    {settings.voting_closed
                      ? "현재 투표가 마감되어 수정할 수 없어요."
                      : "현재 모임원들이 자유롭게 투표 중이에요."}
                  </p>
                </div>
                {settings.voting_closed ? (
                  <Lock className="w-6 h-6 text-[#FF2E93] shrink-0" />
                ) : (
                  <Unlock className="w-6 h-6 text-[#1EC8FF] shrink-0" />
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleToggleSetting("voting_closed", !settings.voting_closed)
                }
                className={`w-full py-3 rounded-full font-black text-sm transition-all active:scale-95 ${
                  settings.voting_closed
                    ? "bg-white text-black"
                    : "bg-[#FF2E93] text-white shadow-[0_6px_20px_rgba(255,46,147,0.35)]"
                }`}
              >
                {settings.voting_closed ? "투표 다시 열기" : "🔒 투표 마감하기"}
              </button>
            </div>

            {/* Results Reveal Button */}
            <div
              className={`rounded-3xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                settings.results_revealed
                  ? "bg-[#1EC8FF]/15 border-[#1EC8FF]/50"
                  : "bg-white/[0.04] border-white/10"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-zinc-400">STEP 2</div>
                  <h2 className="text-lg font-black text-white mt-0.5">
                    어워즈 결과 공개
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    {settings.results_revealed
                      ? "모든 멤버가 폰에서 단상 순위를 볼 수 있어요!"
                      : "지금은 관리자(김민재)만 미리보기가 가능해요."}
                  </p>
                </div>
                {settings.results_revealed ? (
                  <Eye className="w-6 h-6 text-[#1EC8FF] shrink-0" />
                ) : (
                  <EyeOff className="w-6 h-6 text-zinc-400 shrink-0" />
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleToggleSetting("results_revealed", !settings.results_revealed)
                }
                className={`w-full py-3 rounded-full font-black text-sm transition-all active:scale-95 ${
                  settings.results_revealed
                    ? "bg-white/15 text-white border border-white/20"
                    : "bg-[#1EC8FF] text-black shadow-[0_6px_20px_rgba(30,200,255,0.35)]"
                }`}
              >
                {settings.results_revealed
                  ? "결과 다시 비공개로 전환"
                  : "🎉 당일 결과 전체 공개하기"}
              </button>
            </div>

            {/* Rolling Paper Reveal Button */}
            <div
              className={`rounded-3xl p-5 border transition-all flex flex-col justify-between gap-4 ${
                settings.rolling_papers_revealed
                  ? "bg-[#00E5FF]/15 border-[#00E5FF]/50"
                  : "bg-white/[0.04] border-white/10"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-zinc-400">STEP 3</div>
                  <h2 className="text-lg font-black text-white mt-0.5">
                    롤링페이퍼 공개
                  </h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    {settings.rolling_papers_revealed
                      ? "모든 멤버가 받은 롤링페이퍼와 이미지 저장을 열람할 수 있어요!"
                      : "공개 전까지는 본인이 쓴 메모 외에 전부 자물쇠로 가려져요."}
                  </p>
                </div>
                {settings.rolling_papers_revealed ? (
                  <Unlock className="w-6 h-6 text-[#00E5FF] shrink-0" />
                ) : (
                  <Lock className="w-6 h-6 text-zinc-400 shrink-0" />
                )}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleToggleSetting(
                    "rolling_papers_revealed",
                    !settings.rolling_papers_revealed
                  )
                }
                className={`w-full py-3 rounded-full font-black text-sm transition-all active:scale-95 ${
                  settings.rolling_papers_revealed
                    ? "bg-white/15 text-white border border-white/20"
                    : "bg-[#00E5FF] text-black shadow-[0_6px_20px_rgba(0,229,255,0.35)]"
                }`}
              >
                {settings.rolling_papers_revealed
                  ? "롤링페이퍼 다시 비공개로 전환"
                  : "📝 당일 롤링페이퍼 전체 공개"}
              </button>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-black/35 border border-white/10 p-3.5">
              <div className="text-[11px] font-bold text-zinc-400">가입 완료</div>
              <div className="font-display text-2xl font-black text-white mt-0.5">
                {stats.registeredCount}
                <span className="text-sm text-zinc-500">/{stats.totalMembers}</span>
              </div>
            </div>
            <div className="rounded-2xl bg-black/35 border border-white/10 p-3.5">
              <div className="text-[11px] font-bold text-zinc-400">프로필 완성</div>
              <div className="font-display text-2xl font-black text-[#00E5FF] mt-0.5">
                {stats.profileCompletedCount}
                <span className="text-sm text-zinc-500">/{stats.totalMembers}</span>
              </div>
            </div>
            <div className="rounded-2xl bg-black/35 border border-white/10 p-3.5">
              <div className="text-[11px] font-bold text-zinc-400">전체 투표 완료</div>
              <div className="font-display text-2xl font-black text-[#1EC8FF] mt-0.5">
                {stats.fullVotersCount}
                <span className="text-sm text-zinc-500">/{stats.totalMembers}</span>
              </div>
            </div>
            <div className="rounded-2xl bg-black/35 border border-white/10 p-3.5">
              <div className="text-[11px] font-bold text-zinc-400">익명 게시글</div>
              <div className="font-display text-2xl font-black text-[#FFD600] mt-0.5">
                {stats.totalPostsCount}
              </div>
            </div>
          </div>
        </section>

        {/* ================= 1-1. 모임원 공지 알림 ================= */}
        <section className="rounded-[30px] bg-gradient-to-br from-[#FFD600]/12 via-[#14141A] to-[#14141A] border border-[#FFD600]/35 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-black text-white">📢 모임원 공지 알림</h2>
              <p className="text-xs text-zinc-400 mt-1">
                올리면 모든 모임원 홈 상단 종(🔔)에 새 공지로 뜨고, 앱을 보는 중이면 상단 배너로도 알려요.
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#FFD600] bg-[#FFD600]/12 border border-[#FFD600]/35 rounded-full px-3 py-1">
              지금 공지 {notices.length}개
            </span>
          </div>

          <div className="space-y-2">
            <input
              type="text"
              value={noticeTitle}
              maxLength={80}
              onChange={(e) => setNoticeTitle(e.target.value)}
              placeholder="제목 (선택 · 예: 오늘 7시 산카이!)"
              className="w-full rounded-xl bg-black/35 border border-white/12 px-3.5 py-2.5 text-sm font-bold text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600]"
            />
            <textarea
              rows={3}
              value={noticeContent}
              maxLength={600}
              onChange={(e) => setNoticeContent(e.target.value)}
              placeholder="공지 내용을 적어 주세요. (예: 오늘 저녁 7시 산카이 숙대입구점에서 만나요!)"
              className="w-full rounded-xl bg-black/35 border border-white/12 px-3.5 py-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#FFD600] resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-zinc-500">{noticeContent.length} / 600</span>
              <button
                type="button"
                onClick={handleCreateNotice}
                disabled={noticeBusy || !noticeContent.trim()}
                className="px-5 py-2.5 rounded-full bg-[#FFD600] text-black font-black text-sm flex items-center gap-1.5 shadow-[0_6px_20px_rgba(255,214,0,0.3)] active:scale-95 transition-transform disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
                {noticeBusy ? "올리는 중..." : "공지 올리기"}
              </button>
            </div>
          </div>

          {notices.length > 0 && (
            <div className="space-y-2 pt-1">
              {notices.map((n) => (
                <div
                  key={n.id}
                  className="rounded-2xl bg-black/35 border border-white/10 px-3.5 py-3 flex items-start gap-2"
                >
                  <div className="min-w-0 flex-1">
                    {n.title && (
                      <p className="text-sm font-black text-white truncate">{n.title}</p>
                    )}
                    <p className="text-[13px] text-zinc-200 leading-relaxed whitespace-pre-wrap break-words">
                      {n.content}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-1">
                      {new Date(n.created_at).toLocaleString("ko-KR", {
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteNotice(n.id)}
                    disabled={noticeBusy}
                    aria-label="공지 삭제"
                    className="p-1.5 rounded-lg text-zinc-500 hover:text-[#FF2E93] hover:bg-[#FF2E93]/10 transition-colors shrink-0 disabled:opacity-40"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ================= 1-2. 앱 오류 신고 (모임원 → 관리자) ================= */}
        <section
          id="bug-reports"
          className="rounded-[30px] bg-gradient-to-br from-[#FF6B4A]/12 via-[#14141A] to-[#14141A] border border-[#FF6B4A]/35 p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-black text-white">🐞 앱 오류 신고</h2>
              <p className="text-xs text-zinc-400 mt-1">
                모임원이 홈의 앱 오류 신고 카드로 남긴 내용이에요. 해결 완료로 바꾸면 상단 종(🔔) 알림에서 사라집니다.
              </p>
            </div>
            <span className="text-[11px] font-bold text-[#FF9B80] bg-[#FF6B4A]/12 border border-[#FF6B4A]/35 rounded-full px-3 py-1">
              미해결 {bugReports.filter((r) => r.status === "open").length}건 · 전체 {bugReports.length}건
            </span>
          </div>

          {bugReports.length === 0 ? (
            <div className="rounded-2xl bg-black/30 border border-white/10 px-4 py-7 text-center">
              <p className="text-2xl" aria-hidden>
                🎉
              </p>
              <p className="mt-2 text-[13px] font-black text-white">
                아직 들어온 앱 오류 신고가 없어요
              </p>
              <p className="mt-1 text-[11px] text-zinc-500">
                모임원이 신고를 남기면 여기와 상단 종에 바로 떠요.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {[...bugReports]
                .sort((a, b) =>
                  a.status === b.status ? 0 : a.status === "open" ? -1 : 1
                )
                .map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-2xl border px-3.5 py-3 ${
                      r.status === "resolved"
                        ? "bg-black/25 border-white/[0.08] opacity-70"
                        : "bg-black/35 border-[#FF6B4A]/35"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-[#FF6B4A]/18 text-[#FF9B80] text-[10px] font-black">
                            {r.screen}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              r.status === "open"
                                ? "bg-[#FF2E93]/18 text-[#FF7AB8]"
                                : "bg-[#1EC8FF]/15 text-[#1EC8FF]"
                            }`}
                          >
                            {r.status === "open" ? "미해결" : "해결 완료 ✓"}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[13px] text-zinc-100 leading-relaxed whitespace-pre-wrap break-words">
                          {r.content}
                        </p>
                        <p className="text-[10px] text-zinc-500 mt-1">
                          {r.reporter_name} ({r.reporter_nickname}) ·{" "}
                          {new Date(r.created_at).toLocaleString("ko-KR", {
                            month: "numeric",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleBugReport(r)}
                          disabled={bugBusy}
                          className={`px-2.5 py-1.5 rounded-full text-[10.5px] font-black flex items-center gap-1 whitespace-nowrap transition-colors disabled:opacity-40 ${
                            r.status === "open"
                              ? "bg-[#1EC8FF] text-black hover:brightness-110"
                              : "bg-white/[0.08] text-zinc-300 hover:bg-white/15 border border-white/12"
                          }`}
                        >
                          {r.status === "open" ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" />
                              해결
                            </>
                          ) : (
                            <>
                              <RotateCcw className="w-3 h-3" />
                              다시 열기
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBugReport(r.id)}
                          disabled={bugBusy}
                          aria-label="앱 오류 신고 삭제"
                          className="px-2.5 py-1.5 rounded-full text-[10.5px] font-black bg-white/[0.05] text-zinc-400 hover:text-[#FF2E93] hover:bg-[#FF2E93]/10 border border-white/10 flex items-center justify-center gap-1 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3 h-3" />
                          삭제
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>

          </>
        )}

        {adminTab === "members" && (
          <>
        {/* ================= 1.5 투표 완료 · 미완료 요약 ================= */}
        <section className="rounded-[30px] bg-[#14141A] border border-white/12 p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-black text-white">🗳️ 어워즈 투표 현황</h2>
            <span className="text-[11px] font-bold text-zinc-500">
              마감 전까지 누가 남았는지 한눈에
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {/* ✅ 투표 완료 */}
            <div className="rounded-2xl bg-black/35 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-emerald-400">✅ 투표 완료</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-400/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-black">
                  {completedMembers.length}명
                </span>
              </div>

              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all"
                  style={{ width: `${voteProgressPct}%` }}
                />
              </div>
              <p className="font-display text-[10px] font-bold text-zinc-500">
                {completedMembers.length}/{ALLOWED_MEMBERS.length}명 · {voteProgressPct}%
              </p>

              <div className="flex flex-wrap gap-1.5">
                {completedMembers.length === 0 ? (
                  <span className="text-xs font-bold text-zinc-500">아직 없어요</span>
                ) : (
                  completedMembers.map((m) => (
                    <span
                      key={m.name}
                      className="px-2.5 py-1 rounded-full bg-emerald-400/12 border border-emerald-400/35 text-emerald-300 text-[11px] font-extrabold"
                    >
                      {m.name}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* ⏳ 투표 미완료 */}
            <div className="rounded-2xl bg-black/35 border border-white/10 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-black text-amber-300">⏳ 투표 미완료</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-300/15 border border-amber-300/40 text-amber-200 text-[11px] font-black">
                  {incompleteMembers.length}명
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {incompleteMembers.length === 0 ? (
                  <span className="text-sm font-black text-emerald-300">🎉 전원 완료!</span>
                ) : (
                  incompleteMembers.map((m) => (
                    <span
                      key={m.name}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-extrabold ${
                        m.registered
                          ? "bg-amber-300/10 border-amber-300/30 text-amber-200"
                          : "bg-white/[0.05] border-white/15 text-zinc-400"
                      }`}
                    >
                      <span>{m.name}</span>
                      <span
                        className={`font-display text-[10px] ${
                          m.registered ? "text-amber-300/80" : "text-zinc-500"
                        }`}
                      >
                        {m.registered
                          ? `${m.votes_completed}/${m.total_questions}`
                          : "미가입"}
                      </span>
                    </span>
                  ))
                )}
              </div>

              <p className="text-[10px] font-bold text-zinc-500">
                미가입 {incompleteMembers.filter((m) => !m.registered).length}명 · 진행 중{" "}
                {incompleteMembers.filter((m) => m.registered).length}명
              </p>
            </div>
          </div>
        </section>

        {/* ================= 2. 15 MEMBERS & PIN RESET ================= */}
        <section className="rounded-[30px] bg-[#14141A] border border-white/12 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#1EC8FF]" />
              <h2 className="text-lg font-black text-white">
                {ALLOWED_MEMBERS.length}명 참여 현황 & 비밀번호 초기화
              </h2>
            </div>
            <span className="text-xs text-zinc-500">초기화 기본 PIN: 0000</span>
          </div>

          {/* One-click KakaoTalk Reminder & Party Schedule Copy */}
          {(() => {
            const pendingProfile = memberStatuses
              .filter((m) => !m.profile_completed)
              .map((m) => m.name);
            const pendingVote = memberStatuses
              .filter(
                (m) =>
                  m.profile_completed &&
                  m.total_questions > 0 &&
                  m.votes_completed < m.total_questions
              )
              .map((m) => m.name);

            const copyText = async (text: string, msg: string) => {
              try {
                await navigator.clipboard.writeText(text);
                showToast(msg);
              } catch {
                window.prompt("아래 문구를 복사해 주세요:", text);
              }
            };

            const handleCopyReminder = () => {
              const lines = ["🏊‍♂️ [2026 SPLASH 송년회 참여 독려]"];
              if (pendingProfile.length > 0) {
                lines.push(
                  `• 프로필 미작성 (${pendingProfile.length}명): ${pendingProfile.join(", ")}`
                );
              }
              if (pendingVote.length > 0) {
                lines.push(
                  `• 어워즈 투표 미완료 (${pendingVote.length}명): ${pendingVote.join(", ")}`
                );
              }
              if (pendingProfile.length === 0 && pendingVote.length === 0) {
                lines.push("🎉 전원 프로필 & 어워즈 투표 완료! 송년회 날 만나요!");
              } else {
                lines.push(
                  "",
                  "마감 전까지 프로필 · 어워즈 투표 · 롤링페이퍼 참여 부탁드려요! 🙌"
                );
              }
              lines.push(
                "",
                `📅 일시: ${PARTY_EVENT.dateLabel}`,
                `📍 장소: ${PARTY_EVENT.venueFull}`,
                `👉 입장하기: ${APP_URL}`
              );
              copyText(
                lines.join("\n"),
                "📋 미완료 멤버 독려 공지가 복사되었어요! 단톡방에 붙여넣으세요."
              );
            };

            const handleCopySchedule = () => {
              const text = [
                "🥂 [2026 SPLASH 수영모임 송년회 안내]",
                `📅 일시: ${PARTY_EVENT.dateLabel}`,
                `📍 장소: ${PARTY_EVENT.venueFull}`,
                `🗺️ 네이버지도: ${PARTY_EVENT.naverMapUrl}`,
                "",
                "어워즈 투표 & 롤링페이퍼 & 익명 쪽지는 아래 링크에서!",
                `👉 ${APP_URL}`,
              ].join("\n");
              copyText(
                text,
                "📅 송년회 일정·지도 공지가 복사되었어요! 단톡방에 붙여넣으세요."
              );
            };

            return (
              <div className="rounded-2xl bg-black/40 border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-zinc-300 space-y-0.5">
                  <div className="font-extrabold text-white">
                    단톡방 공지 원클릭 복사
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    프로필 미작성 {pendingProfile.length}명 · 투표 미완료{" "}
                    {pendingVote.length}명 자동 추출
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleCopyReminder}
                    className="px-3.5 py-2 rounded-full bg-[#1EC8FF] hover:brightness-110 active:scale-95 text-black font-black text-xs inline-flex items-center gap-1.5 transition-all"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    미완료 독려 복사
                  </button>
                  <button
                    type="button"
                    onClick={handleCopySchedule}
                    className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] active:scale-95 border border-white/15 text-zinc-100 font-extrabold text-xs inline-flex items-center gap-1.5 transition-all"
                  >
                    <Calendar className="w-3.5 h-3.5 text-[#00E5FF]" />
                    일정·지도 복사
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="space-y-2">
            {memberStatuses.map((m) => (
              <div
                key={m.name}
                className="rounded-2xl bg-white/[0.035] border border-white/[0.07] px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-[160px]">
                  {/* 익명성: 관리자 화면에서도 실명과 익명 니네임을 이어 붙이지 않는다 (가입 여부만 표시) */}
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                      m.registered
                        ? "bg-[#1EC8FF]/18 border border-[#1EC8FF]/45 text-[#1EC8FF]"
                        : "bg-white/[0.05] border border-white/12 text-zinc-500"
                    }`}
                  >
                    {m.registered ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <Lock className="w-3 h-3" />
                    )}
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-extrabold text-sm text-white">
                        {m.name}
                      </span>
                      {m.isAdmin && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#FFD600] text-black font-black">
                          관리자
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[11px] font-bold ${
                        m.registered ? "text-[#7CEEFF]" : "text-zinc-500"
                      }`}
                    >
                      {m.registered ? "가입 완료" : "아직 미가입"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      m.profile_completed
                        ? "bg-[#00E5FF]/15 text-[#7CEEFF]"
                        : "bg-white/[0.06] text-zinc-500"
                    }`}
                  >
                    {m.profile_completed ? "프로필 OK" : "프로필 전"}
                  </span>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 ${
                      m.total_questions > 0 &&
                      m.votes_completed >= m.total_questions
                        ? "bg-[#1EC8FF]/20 text-[#1EC8FF]"
                        : "bg-white/[0.06] text-zinc-400"
                    }`}
                  >
                    {m.votes_completed >= m.total_questions &&
                      m.total_questions > 0 && (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                    투표 {m.votes_completed}/{m.total_questions}
                  </span>

                  {m.registered && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResetPin(m)}
                      className="px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-[#FFD600] hover:text-black text-xs font-extrabold text-zinc-200 flex items-center gap-1 transition-all"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      PIN 초기화
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

          </>
        )}

        {adminTab === "awards" && (
          <>
        {/* ================= 3. QUESTIONS MANAGEMENT ================= */}
        <section className="rounded-[30px] bg-[#14141A] border border-white/12 p-5 sm:p-6 space-y-4">
          <h2 className="text-lg font-black text-white">
            어워즈 질문 관리 ({questions.length}개)
          </h2>

          <form onSubmit={handleAddQuestion} className="space-y-2.5 rounded-2xl bg-white/[0.04] border border-white/10 p-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newQuestionTag}
                onChange={(e) => setNewQuestionTag(e.target.value)}
                placeholder="영문 태그 (예: BEST SWIMMER)"
                className="rounded-xl bg-black/40 border border-white/12 px-3 py-2.5 text-xs font-bold text-white"
              />
              <select
                value={newQuestionType}
                onChange={(e) =>
                  setNewQuestionType(e.target.value as "member" | "free")
                }
                className="rounded-xl bg-black/40 border border-white/12 px-3 py-2.5 text-xs font-bold text-white"
              >
                <option value="member">멤버 선택 + 설명형</option>
                <option value="free">자유 메시지형 (단상 없음)</option>
              </select>
              <button
                type="submit"
                disabled={busy || !newQuestionText.trim()}
                className="rounded-xl bg-[#1EC8FF] text-black font-black text-xs py-2.5 flex items-center justify-center gap-1 disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
                질문 추가
              </button>
            </div>
            <input
              type="text"
              value={newQuestionText}
              onChange={(e) => setNewQuestionText(e.target.value)}
              placeholder="새 질문 내용을 입력하세요..."
              className="w-full rounded-xl bg-black/40 border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500"
            />
          </form>

          <div className="space-y-2">
            {questions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-2xl bg-white/[0.03] border border-white/[0.07] px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display text-xs font-black text-[#1EC8FF]">
                      질문 {String(idx + 1).padStart(2, "0")}
                    </span>
                    {q.question_type === "free" && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFD600]/20 text-[#FFD600]">
                        자유작성
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-white mt-1">
                    {q.text}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteQuestion(q)}
                  className="p-2 rounded-xl text-zinc-500 hover:text-[#FF2E93] hover:bg-[#FF2E93]/10 shrink-0 transition-colors"
                  title="질문 삭제"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* ================= 3-1. CASTING BOARD POSTER/MATCHING (Q7) ================= */}
        <section className="rounded-[30px] bg-[#14141A] border border-white/12 p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-black text-white">🎬 캐스팅 보드 (7번 질문)</h2>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400 break-keep">
                투표에 적힌 연예인·캐릭터 이름과 작품, 포스터 이미지 주소를 넣으면 결과 탭과 발표화면 카드에 바로 들어가요. 비워 두면 모임원 실명과 적힌 이유만 보여요. 누가 투표했는지는 여기에도 표시되지 않아요.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white/[0.06] border border-white/10 px-2.5 py-1 text-[10px] font-black text-zinc-300">
              {castingCards.length}장
            </span>
          </div>

          {!castingLoaded ? (
            <p className="text-xs text-zinc-500">불러오는 중…</p>
          ) : castingCards.length === 0 ? (
            <p className="rounded-2xl bg-white/[0.03] border border-white/10 px-4 py-4 text-xs font-semibold text-zinc-400">
              아직 캐스팅(연예인·캐릭터 매칭) 투표가 없어요. 투표가 들어오면 여기에 카드가 생겨요.
            </p>
          ) : (
            <>
              <div className="space-y-2.5">
                {castingCards.map((card, idx) => (
                  <div
                    key={card.key}
                    className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white">
                        CAST #{String(idx + 1).padStart(2, "0")} · {card.targetName}
                      </span>
                      <span className="font-display text-[10px] font-bold text-zinc-500 truncate">
                        {card.key}
                      </span>
                    </div>

                    {card.reason && (
                      <p className="text-[11px] leading-relaxed text-zinc-400 break-keep">
                        “{card.reason}”
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={castingValue(card, "matchedName")}
                        onChange={(e) =>
                          setCastingValue(card, "matchedName", e.target.value)
                        }
                        placeholder="매칭 이름 (예: 카리나)"
                        className="rounded-xl bg-black/40 border border-white/12 px-3 py-2 text-xs text-white placeholder:text-zinc-600"
                      />
                      <input
                        type="text"
                        value={castingValue(card, "workTitle")}
                        onChange={(e) =>
                          setCastingValue(card, "workTitle", e.target.value)
                        }
                        placeholder="작품·그룹 (예: aespa)"
                        className="rounded-xl bg-black/40 border border-white/12 px-3 py-2 text-xs text-white placeholder:text-zinc-600"
                      />
                      <input
                        type="text"
                        value={castingValue(card, "kindLabel")}
                        onChange={(e) =>
                          setCastingValue(card, "kindLabel", e.target.value)
                        }
                        placeholder="구분 (예: 가수 · 연예인)"
                        className="rounded-xl bg-black/40 border border-white/12 px-3 py-2 text-xs text-white placeholder:text-zinc-600"
                      />
                      <input
                        type="url"
                        inputMode="url"
                        value={castingValue(card, "imageUrl")}
                        onChange={(e) =>
                          setCastingValue(card, "imageUrl", e.target.value)
                        }
                        placeholder="포스터 이미지 주소 (https://…)"
                        className="rounded-xl bg-black/40 border border-white/12 px-3 py-2 text-xs text-white placeholder:text-zinc-600"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={handleSaveCasting}
                disabled={busy}
                className="w-full h-11 rounded-full bg-[#A3E635] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-40 transition-all"
              >
                캐스팅 매칭 정보 저장
              </button>
            </>
          )}
        </section>

        {/* ================= 3-2. FINAL OVERALL STANDINGS ONE-LINE SUMMARIES ================= */}
        <section className="rounded-[30px] bg-[#14141A] border border-white/12 p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-black text-white">
                ✨ 종합 최종 순위 한 줄 총평 (FINAL)
              </h2>
              <p className="mt-1 text-[11px] leading-relaxed text-zinc-400 break-keep">
                최종 순위표의 각 멤버 이름 밑에 들어가는 한 줄 총평입니다. 비워 두면 수상 부문과 투표 이유를 종합한 자동 총평이 들어가고, 직접 적어 저장하면 그 문구가 우선 표시돼요.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-[#FFD600]/15 border border-[#FFD600]/35 px-2.5 py-1 text-[10px] font-black text-[#FFE875]">
              {finaleStandings.length}명
            </span>
          </div>

          {!finaleLoaded ? (
            <p className="text-xs text-zinc-500">불러오는 중…</p>
          ) : finaleStandings.length === 0 ? (
            <p className="rounded-2xl bg-white/[0.03] border border-white/10 px-4 py-4 text-xs font-semibold text-zinc-400">
              아직 집계된 수상 멤버가 없어요. 투표가 들어오면 여기에 순위별로 표시됩니다.
            </p>
          ) : (
            <>
              <div className="space-y-3">
                {finaleStandings.map((member) => {
                  const val = finaleSummaryValue(member.name);
                  const isCustom = val.trim().length > 0;
                  return (
                    <div
                      key={member.name}
                      className="rounded-2xl bg-white/[0.03] border border-white/[0.07] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#FFD600]/15 border border-[#FFD600]/35 font-display text-[11px] font-black text-[#FFE875] shrink-0">
                            {member.rank}
                          </span>
                          <span className="text-sm font-black text-white truncate">
                            {member.name}
                          </span>
                          <span className="text-[11px] font-bold text-zinc-400 tabular-nums shrink-0">
                            {member.points}점 · 🥇{member.gold} 🥈{member.silver} 🥉{member.bronze}
                          </span>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black ${
                            isCustom
                              ? "bg-[#1EC8FF]/15 text-[#7CEBFF] border border-[#1EC8FF]/35"
                              : "bg-white/[0.05] text-zinc-400 border border-white/10"
                          }`}
                        >
                          {isCustom ? "직접 작성" : "자동 요약"}
                        </span>
                      </div>

                      {member.allReasons.length > 0 && (
                        <div className="rounded-xl bg-black/30 border border-white/[0.05] px-3 py-2 space-y-1 max-h-28 overflow-y-auto">
                          <div className="text-[10px] font-extrabold text-zinc-500">
                            모인 투표 이유 ({member.allReasons.length}건 · 익명)
                          </div>
                          {member.allReasons.slice(0, 8).map((r, rIdx) => (
                            <p
                              key={`${member.name}-reason-${rIdx}`}
                              className="text-[11px] text-zinc-300 leading-snug break-keep"
                            >
                              <span className="font-display text-zinc-500 mr-1">
                                Q{r.questionNumber}
                                {r.medal === 1
                                  ? "🥇"
                                  : r.medal === 2
                                  ? "🥈"
                                  : r.medal === 3
                                  ? "🥉"
                                  : ""}
                              </span>
                              “{r.reason}”
                            </p>
                          ))}
                        </div>
                      )}

                      <input
                        type="text"
                        maxLength={140}
                        value={val}
                        onChange={(e) =>
                          setFinaleSummaryDraft((prev) => ({
                            ...prev,
                            [member.name]: e.target.value,
                          }))
                        }
                        placeholder={`자동: ${member.autoSummary}`}
                        className="w-full rounded-xl bg-black/40 border border-white/12 px-3 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-[#FFD600]/60 focus:outline-none"
                      />
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSaveFinaleSummaries}
                disabled={busy}
                className="w-full h-11 rounded-full bg-[#FFD600] text-black font-black text-sm hover:brightness-110 active:scale-[0.98] disabled:opacity-40 transition-all"
              >
                한 줄 총평 저장
              </button>
            </>
          )}
        </section>

          </>
        )}

        {adminTab === "community" && (
          <>
        {/* ================= 4.5 MANITO & PARTY ATTENDEES MANAGEMENT ================= */}
        <section className="rounded-[30px] bg-[#14141A] border border-[#FFD600]/25 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Gift className="w-5 h-5 text-[#FFD600]" />
              <div>
                <h2 className="text-lg font-black text-white">
                  송년회 참석자 & 마니또 풀 관리
                </h2>
                <p className="text-xs text-zinc-400">
                  참석자만 마니또 풀에 포함됩니다 (현재 참석{" "}
                  <strong className="text-[#1EC8FF]">{attendingPool.length}명</strong> / 불참{" "}
                  <strong className="text-zinc-300">
                    {ALLOWED_MEMBERS.length - attendingPool.length}명
                  </strong>
                  )
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleReshuffleManito}
                className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-extrabold text-zinc-100 flex items-center gap-1.5 disabled:opacity-40"
              >
                <Shuffle className="w-3.5 h-3.5 text-[#FFD600]" />
                다시 섞기
              </button>
              <button
                type="button"
                onClick={handleToggleManitoTable}
                className="px-3.5 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-bold text-zinc-200"
              >
                {showManitoTable ? "배정표 숨기기" : "배정표 보기 (스포 주의)"}
              </button>
            </div>
          </div>

          {/* Manito Visibility Gate (멤버 화면 공개 / 비공개 전환) */}
          <div
            className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
              settings.manito_revealed
                ? "bg-[#1EC8FF]/12 border-[#1EC8FF]/45"
                : "bg-white/[0.04] border-white/12"
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                  settings.manito_revealed
                    ? "bg-[#1EC8FF]/20 border-[#1EC8FF]/45 text-[#1EC8FF]"
                    : "bg-white/[0.06] border-white/15 text-zinc-400"
                }`}
              >
                {settings.manito_revealed ? (
                  <Unlock className="w-5 h-5" />
                ) : (
                  <Lock className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-black text-white">마니또 공개 상태</span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-black border ${
                      settings.manito_revealed
                        ? "bg-[#1EC8FF] text-black border-[#1EC8FF]"
                        : "bg-white/[0.08] text-zinc-300 border-white/15"
                    }`}
                  >
                    {settings.manito_revealed ? "🔓 현재 공개 중" : "🔒 현재 비공개"}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                  {settings.manito_revealed
                    ? "멤버들이 각자 메인 화면에서 자기 마니또를 확인할 수 있어요."
                    : "불참자 확정 전까지 잠금 상태예요. 참석자가 정해지면 공개해 주세요. (지금은 여기 관리자만 볼 수 있음)"}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleToggleManitoReveal(!settings.manito_revealed)}
              className={`px-4 py-2.5 rounded-full font-black text-xs transition-all active:scale-95 disabled:opacity-40 whitespace-nowrap ${
                settings.manito_revealed
                  ? "bg-white/12 text-zinc-100 border border-white/20"
                  : "bg-[#1EC8FF] text-black shadow-[0_6px_20px_rgba(30,200,255,0.3)]"
              }`}
            >
              {settings.manito_revealed
                ? "🔒 마니또 다시 비공개로 전환"
                : "🔓 마니또 공개하기"}
            </button>
          </div>

          {/* 15-Member Attendance Toggle Grid (Admin Only) */}
          <div className="space-y-3 rounded-2xl bg-black/30 border border-white/10 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-300">
                멤버를 눌러 송년회 참석 / 불참(마니또 제외) 전환
              </span>
              <span className="text-[11px] text-zinc-500">
                파랑: 참석 · 회색: 불참
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {ALLOWED_MEMBERS.map((memberName) => {
                const attending = attendingPool.includes(memberName);
                return (
                  <button
                    key={memberName}
                    type="button"
                    onClick={() => toggleAttendee(memberName)}
                    className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all border flex items-center justify-center gap-1.5 ${
                      attending
                        ? "bg-[#1EC8FF]/20 border-[#1EC8FF]/60 text-[#1EC8FF]"
                        : "bg-white/[0.03] border-white/10 text-zinc-500 line-through"
                    }`}
                  >
                    <span>{memberName}</span>
                  </button>
                );
              })}
            </div>

            {poolChanged && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveAttendeesSmart}
                className="w-full py-3 rounded-full bg-[#FFD600] text-black font-black text-sm hover:brightness-110 active:scale-[0.99] transition-all shadow-[0_6px_20px_rgba(255,214,0,0.3)]"
              >
                참석자 {attendingPool.length}명 스마트 반영 (최소 인원만 변경)
              </button>
            )}

            {manitoChangeReport && (
              <div className="rounded-2xl bg-[#1EC8FF]/12 border border-[#1EC8FF]/40 p-3.5 space-y-1.5 text-xs">
                <div className="font-black text-[#1EC8FF]">
                  ✅ 스마트 최소 변경 완료! (나머지 멤버는 기존 마니또 그대로 유지)
                </div>
                {manitoChangeReport.addedMembers.length > 0 && (
                  <p className="text-zinc-200">
                    • 새로 추가됨:{" "}
                    <strong className="text-white">
                      {manitoChangeReport.addedMembers.join(", ")}
                    </strong>
                  </p>
                )}
                {manitoChangeReport.removedMembers.length > 0 && (
                  <p className="text-zinc-200">
                    • 불참 제외됨:{" "}
                    <strong className="text-white">
                      {manitoChangeReport.removedMembers.join(", ")}
                    </strong>
                  </p>
                )}
                <p className="text-[#FFE875] font-bold pt-0.5">
                  {manitoChangeReport.changedExisting.length > 0
                    ? `📢 마니또가 바뀐 기존 멤버: ${manitoChangeReport.changedExisting.join(", ")} → 이 분께만 다시 확인하라고 알려주세요!`
                    : "🎉 기존 멤버 중 마니또가 바뀐 사람이 아무도 없습니다!"}
                </p>
              </div>
            )}
          </div>

          {showManitoTable && manitoList.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {manitoList.map((row) => (
                <div
                  key={row.giver_name}
                  className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2 flex items-center justify-between text-xs"
                >
                  <span className="font-bold text-white">{row.giver_name}</span>
                  <span className="text-zinc-500">→</span>
                  <span className="font-black text-[#FFD600]">
                    {row.receiver_name}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ================= 4. BOARD MODERATION ================= */}
        {posts.length > 0 && (
          <section className="rounded-[30px] bg-[#14141A] border border-white/12 p-5 sm:p-6 space-y-3">
            <h2 className="text-lg font-black text-white">
              익명 게시판 관리 ({posts.length})
            </h2>
            <div className="space-y-2">
              {posts.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white/[0.03] border border-white/[0.07] px-4 py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-400">
                      {p.author_emoji} {p.author_nickname} · 좋아요 {p.like_count}
                    </div>
                    <div className="text-sm font-bold text-white truncate">
                      {p.title}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeletePost(p.id)}
                    className="p-2 rounded-xl text-zinc-500 hover:text-[#FF2E93] hover:bg-[#FF2E93]/10 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
          </>
        )}

        {adminTab === "control" && (
          <>
        {/* ================= 5. TEST DATA RESET ZONE ================= */}
        <section className="rounded-[30px] bg-[#1A1217] border border-[#FF2E93]/35 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-[#FF2E93]" />
            <div>
              <h2 className="text-lg font-black text-white">테스트 내용 초기화</h2>
              <p className="text-xs text-zinc-400">
                테스트가 끝나고 실제 모임원들에게 공유하기 전에 데이터를 깔끔하게 비울 수 있어요.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleResetData("activity")}
              className="rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 p-4 text-left transition-all disabled:opacity-40"
            >
              <div className="text-sm font-black text-white">
                활동 데이터만 초기화
              </div>
              <p className="text-xs text-zinc-400 mt-1">
                가입된 회원·프로필은 유지하고, 투표·게시판·롤링페이퍼·쪽지만 비웁니다.
              </p>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleResetData("full")}
              className="rounded-2xl bg-[#FF2E93]/18 hover:bg-[#FF2E93]/30 border border-[#FF2E93]/50 p-4 text-left transition-all disabled:opacity-40"
            >
              <div className="text-sm font-black text-[#FF8EC4]">
                전체 초기화 (처음 상태로)
              </div>
              <p className="text-xs text-zinc-300 mt-1">
                김민재(2917)와 12개 질문만 남기고 테스트 회원과 모든 내용을 싹 비웁니다.
              </p>
            </button>
          </div>
        </section>
          </>
        )}
      </main>
    </div>
  );
}
