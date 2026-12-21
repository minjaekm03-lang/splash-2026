"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Bug,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  Gift,
  Layers,
  Lightbulb,
  ListChecks,
  Lock,
  MessageCircle,
  MessageSquare,
  Radio,
  Send,
  Sparkles,
  StickyNote,
  Trophy,
  UserCheck,
  Waves,
  X,
} from "lucide-react";
import { ALLOWED_MEMBERS, MANITO_VIEWERS, PARTY_EVENT } from "@/lib/constants";
import { InstallAppGuideButton } from "@/components/InstallAppGuideButton";
import { canUseSwimVote } from "@/lib/permissions";
import { useSwimVote } from "@/lib/useSwimVote";
import { SwimVoteHomeCard, SwimVoteModal } from "@/components/SwimVoteModal";
import type { Variants } from "framer-motion";
import type {
  ManitoAssignmentRecord,
  MemberCardData,
  PublicBucketItem,
  PublicRollingPaper,
  PublicUser,
} from "@/lib/types";

type NavTabId =
  | "members"
  | "awards"
  | "rolling"
  | "board"
  | "messages"
  | "bucket"
  | "suggestions"
  | "games";

// 홈 카드가 위에서 아래로 짧고 경쾌하게 순차 등장
const homeContainer: Variants = {
  hidden: {},
  show: {
    transition: { staggerChildren: 0.03, delayChildren: 0.02 },
  },
};

const homeItem: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
  },
};

const cardTap = { scale: 0.975, transition: { type: "spring" as const, stiffness: 500, damping: 30 } };

/**
 * 첫 데이터가 도착하기 전 카드 자리를 미리 잡아 두는 플레이스홀더.
 * 어워즈·롤링페이퍼가 위에 있다가 응답과 함께 아래로 내려가는 순서 점프를
 * 보여 주지 않도록, 실제 카드 그리드는 값을 받은 뒤에 한 번에 그린다.
 */
function HomeStatsSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <div className="h-[104px] rounded-[24px] bg-white/[0.05] border border-white/[0.08] animate-pulse" />
      <div className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-[126px] rounded-[24px] bg-white/[0.05] border border-white/[0.08] animate-pulse"
            style={{ animationDelay: `${i * 60}ms` }}
          />
        ))}
      </div>
      {/* 익명 게시판 | 오류 신고 자리 — 실제 화면과 같은 2열 카드 */}
      <div className="grid grid-cols-2 gap-3">
        {[0, 1].map((i) => (
          <div
            key={`b${i}`}
            className="h-[126px] rounded-[24px] bg-white/[0.05] border border-white/[0.08] animate-pulse"
            style={{ animationDelay: `${240 + i * 60}ms` }}
          />
        ))}
      </div>
    </div>
  );
}

/** 홈 `참여 현황` 표의 한 줄 — 모임원 한 명의 세 가지 참여 상태(완료·진행 중·미시작) */
interface ParticipationRow {
  name: string;
  registered: boolean;
  profile: boolean;
  rolling: boolean;
  rolling_count: number;
  rolling_total: number;
  voted: boolean;
  voted_count: number;
  total_questions: number;
}

interface ParticipationData {
  members: ParticipationRow[];
  total_questions: number;
  rolling_total: number;
  totals: { members: number; profile: number; rolling: number; voted: number };
}

interface MainHomeTabProps {
  currentUser: PublicUser;
  unreadCount: number;
  /** 홈 탭이 지금 화면에 보이는지 — 다른 탭에 있는 동안은 false이고, 돌아올 때 조용히 갱신한다 */
  isActive: boolean;
  onNavigateTab: (tab: NavTabId) => void;
  onStartAnonymousChat: (memberName: string) => void;
  /** 홈의 `오류 신고` 카드를 누르면 오류 신고 화면(모달)을 연다 */
  onOpenBugReport: () => void;
  /** 운영진 전용 `운영 현황` 팝업 — 열림 상태와 뒤로 가기 히스토리는 홈 화면이 관리한다 */
  operatorModalOpen: boolean;
  onOpenOperatorModal: () => void;
  onCloseOperatorModal: () => void;
  /** 김민재 님 전용 `주말 수영 투표` 팝업 — 열림 상태와 뒤로 가기 히스토리는 홈 화면이 관리한다 */
  swimModalOpen: boolean;
  onOpenSwimModal: () => void;
  onCloseSwimModal: () => void;
}

/** 진행 상태를 한 줄로 풀어 쓴다 (화면 읽어 주기용) */
function progressText(done: boolean, count: number, total: number): string {
  if (done) return "완료";
  if (count > 0) return `진행 중 ${count}/${total}`;
  return "미시작";
}

/** 참여 상태 셀 — 완료 ✓ / 진행 중 n/전체(앰버 배지) / 미시작 • */
function ProgressCell({ done, count, total }: { done: boolean; count: number; total: number }) {
  if (done) {
    return <CheckCircle2 className="w-[16px] h-[16px] text-[#1EC8FF]" aria-hidden />;
  }
  if (total > 0 && count > 0) {
    return (
      <span className="inline-flex items-center justify-center px-1 py-[3px] rounded-md bg-[#FFD600]/15 border border-[#FFD600]/40 text-[#FFE875] text-[10px] font-black leading-none tabular-nums whitespace-nowrap">
        {count}/{total}
      </span>
    );
  }
  return <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" aria-hidden />;
}

function getDDayBadge(): { label: string; isToday: boolean } {
  const now = new Date();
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

  if (diffDays === 0) return { label: "D-DAY 🎉", isToday: true };
  if (diffDays > 0) return { label: `D-${diffDays}`, isToday: false };
  return { label: `D+${Math.abs(diffDays)}`, isToday: false };
}

export function MainHomeTab({
  currentUser,
  unreadCount,
  isActive,
  onNavigateTab,
  onStartAnonymousChat,
  onOpenBugReport,
  operatorModalOpen,
  onOpenOperatorModal,
  onCloseOperatorModal,
  swimModalOpen,
  onOpenSwimModal,
  onCloseSwimModal,
}: MainHomeTabProps) {
  const dday = useMemo(() => getDDayBadge(), []);

  // Manito privacy state
  const [manitoName, setManitoName] = useState<string | null>(null);
  // 테스트 모드 전환 상태 (김민재 님 전용 버튼)
  const [testSwitching, setTestSwitching] = useState(false);
  const [testError, setTestError] = useState("");  const [manitoRevealedOnce, setManitoRevealedOnce] = useState(false);
  const [manitoVisible, setManitoVisible] = useState(false);
  const [manitoLoading, setManitoLoading] = useState(false);
  const [manitoExcluded, setManitoExcluded] = useState(false);
  // 전역 마니또 비공개 상태 (관리자가 공개하기 전까지는 아무도 볼 수 없음)
  const [manitoLocked, setManitoLocked] = useState(false);

  // Full Manito table modal (strictly 김민재 & 원지영 only)
  const canViewAllManito =
    currentUser.is_admin || MANITO_VIEWERS.includes(currentUser.name);
  const [allManitoOpen, setAllManitoOpen] = useState(false);
  // 운영 현황 팝업 안에서 연 전체 배정표인지 — 팝업이 닫히면(뒤로 가기 포함) 표도 같이 내린다
  const [allManitoFromOperator, setAllManitoFromOperator] = useState(false);
  const [allManitoList, setAllManitoList] = useState<ManitoAssignmentRecord[]>([]);
  const [allManitoLoading, setAllManitoLoading] = useState(false);

  // Lightweight live progress stats for quick cards
  const [completedMembers, setCompletedMembers] = useState<number | null>(null);
  const [totalMembers, setTotalMembers] = useState(ALLOWED_MEMBERS.length);
  const [myVotesCount, setMyVotesCount] = useState<number | null>(null);
  const [totalQuestions, setTotalQuestions] = useState(12);
  const [awardsLocked, setAwardsLocked] = useState(false);
  // 내가 롤링페이퍼를 쓴 대상 인원 수 (중복 제거)
  const [writtenMembersCount, setWrittenMembersCount] = useState<number | null>(null);
  const rollingTargetTotal = useMemo(
    () => ALLOWED_MEMBERS.filter((m) => m !== currentUser.name).length,
    [currentUser.name]
  );
  const rollingCompleted =
    writtenMembersCount !== null &&
    rollingTargetTotal > 0 &&
    writtenMembersCount >= rollingTargetTotal;
  const [topBucket, setTopBucket] = useState<PublicBucketItem | null>(null);
  const [bucketCount, setBucketCount] = useState<number>(0);
  const [suggestionCount, setSuggestionCount] = useState<number>(0);

  // 운영진(김민재·원지영) 홈에만 보이는 운영 현황 버튼·팝업 — 참여 현황 + 참석자·마니또 관리
  const canViewParticipation = MANITO_VIEWERS.includes(currentUser.name);
  // 김민재 님 본인 전용 — 주말 수영 투표 테스트 카드 (원지영·일반 모임원·숨김 테스트 계정에는 없음)
  const canUseSwimVoteCard = canUseSwimVote(currentUser);
  const swimVote = useSwimVote(canUseSwimVoteCard);
  const { load: loadSwimVote } = swimVote;
  const isLiveController =
    currentUser.is_admin || MANITO_VIEWERS.includes(currentUser.name);
  const [liveBannerOpen, setLiveBannerOpen] = useState(false);
  const [participation, setParticipation] = useState<ParticipationData | null>(null);

  // 같은 카드의 두 번째 탭(`참석·마니또`) 상태 — 스포일러 데이터라 탭을 열 때 처음 불러온다
  const [operatorTab, setOperatorTab] = useState<"participation" | "manito">(
    "participation"
  );
  const [opLoading, setOpLoading] = useState(false);
  const [opRevealed, setOpRevealed] = useState<boolean | null>(null);
  const [opParticipants, setOpParticipants] = useState<string[]>([]);
  const [opSavedParticipants, setOpSavedParticipants] = useState<string[]>([]);
  const [opBusy, setOpBusy] = useState(false);
  const [opMessage, setOpMessage] = useState("");
  const [opReport, setOpReport] = useState<{
    added: string[];
    removed: string[];
    changed: string[];
  } | null>(null);

  // 첫 로딩이 끝나기 전에는 카드 그리드를 그리지 않는다 (어워즈·롤페가 위에 있다가
  // 응답과 함께 자리를 옮기는 "슈슉" 깜빡임 방지)
  const [initialLoaded, setInitialLoaded] = useState(false);
  // 늦게 도착한 이전 요청의 응답이 최신 값을 덮어쓰지 않도록 세대 번호를 센다
  const loadGenRef = useRef(0);

  const loadStats = useCallback(() => {
    const gen = ++loadGenRef.current;

    return Promise.all([
      fetch("/api/manito", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/members", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/votes", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/rolling-papers", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/bucket-list", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/suggestions", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      // 참여 현황은 운영진(김민재·원지영)에게만 묻는다 — 다른 모임원은 API 자체가 403
      canViewParticipation
        ? fetch("/api/participation", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null)
        : Promise.resolve(null),
    ]).then(([mData, memData, voteData, rollData, bucketData, suggestData, partData]) => {
      // 이 사이에 더 새로운 요청이 시작됐으면 이 응답은 버린다
      if (gen !== loadGenRef.current) return;

      if (mData?.locked) {
        setManitoLocked(true);
        setManitoExcluded(Boolean(mData.excluded));
        setManitoName(null);
        setManitoRevealedOnce(false);
        setManitoVisible(false);
      } else if (mData?.excluded) {
        setManitoExcluded(true);
      } else if (mData?.manito) {
        setManitoExcluded(false);
        setManitoName(mData.manito.receiver_name);
        // 한 번 확인한 상태는 되돌리지 않는다 (테스트 계정은 서버에 남지 않는다)
        setManitoRevealedOnce((prev) => prev || Boolean(mData.manito.revealed));
      }

      if (memData?.members) {
        const list: MemberCardData[] = memData.members;
        setTotalMembers(list.length || ALLOWED_MEMBERS.length);
        setCompletedMembers(list.filter((m) => m.profile_completed).length);
      }

      if (voteData) {
        setLiveBannerOpen(Boolean(voteData.settings?.live_banner_open));
        if (voteData.locked) {
          setAwardsLocked(true);
          setMyVotesCount(null);
        } else {
          setAwardsLocked(false);
          const qList = voteData.questions || [];
          const vRaw = voteData.myVotes || [];
          setTotalQuestions(qList.length || 12);
          setMyVotesCount(
            Array.isArray(vRaw) ? vRaw.length : Object.keys(vRaw).length
          );
        }
      }

      if (rollData) {
        const papers: PublicRollingPaper[] = Array.isArray(rollData.papers)
          ? rollData.papers
          : [];
        setWrittenMembersCount(
          new Set(
            papers
              .filter((p) => p.is_mine && p.target_name !== currentUser.name)
              .map((p) => p.target_name)
          ).size
        );
      }

      if (bucketData?.items) {
        const bList: PublicBucketItem[] = bucketData.items;
        setBucketCount(bList.length);
        setTopBucket(bList[0] || null);
      }

      if (suggestData?.items) {
        setSuggestionCount(suggestData.items.length || 0);
      }

      if (partData?.members) {
        setParticipation(partData as ParticipationData);
      }

      setInitialLoaded(true);
    });
  }, [currentUser.name, canViewParticipation]);

  // 홈에 처음 들어올 때, 그리고 다른 탭에서 홈으로 돌아올 때마다 최신값으로 조용히
  // 갱신한다. 이미 화면에 있는 값은 null로 되돌리지 않아 문구·카드 순서가 그대로 유지된다.
  useEffect(() => {
    if (!isActive) return;
    void loadStats();
  }, [isActive, loadStats]);

  const handleOpenAllManito = async () => {
    if (!canViewAllManito) return;
    setAllManitoFromOperator(operatorModalOpen);
    setAllManitoOpen(true);
    setAllManitoLoading(true);
    try {
      const res = await fetch("/api/manito/all", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAllManitoList(data.assignments || []);
      }
    } finally {
      setAllManitoLoading(false);
    }
  };

  const handleToggleManito = async () => {
    if (manitoVisible) {
      setManitoVisible(false);
      return;
    }
    if (!manitoRevealedOnce) {
      setManitoLoading(true);
      try {
        const res = await fetch("/api/manito", { method: "POST" });
        if (res.ok) {
          const data = await res.json();
          if (data?.locked) {
            setManitoLocked(true);
            setManitoName(null);
            setManitoRevealedOnce(false);
            setManitoVisible(false);
            return;
          }
          if (data?.manito) {
            setManitoName(data.manito.receiver_name);
            setManitoRevealedOnce(true);
            confetti({
              particleCount: 65,
              spread: 65,
              origin: { y: 0.4 },
              colors: ["#1EC8FF", "#FFD600", "#00E5FF", "#FFFFFF"],
            });
          }
        }
      } finally {
        setManitoLoading(false);
      }
    }
    setManitoVisible(true);
  };

  /**
   * 운영 카드 `참석·마니또` 탭 — 스포일러 데이터라 탭을 처음 열 때만 불러온다.
   * 실패해도 홈의 다른 카드는 그대로 보이고, 탭 안에서만 안내한다.
   */
  const loadOperatorManito = useCallback(async () => {
    if (!canViewParticipation) return;
    setOpLoading(true);
    try {
      const res = await fetch("/api/manito/all", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        const ps: string[] = Array.isArray(data.participants) ? data.participants : [];
        setOpParticipants(ps);
        setOpSavedParticipants(ps);
        setOpRevealed(Boolean(data.manito_revealed));
        if (Array.isArray(data.assignments)) setAllManitoList(data.assignments);
      } else {
        setOpMessage("마니또 정보를 불러오지 못했어요.");
      }
    } catch {
      setOpMessage("마니또 정보를 불러오지 못했어요.");
    } finally {
      setOpLoading(false);
    }
  }, [canViewParticipation]);

  const openOperatorManitoTab = useCallback(() => {
    setOperatorTab("manito");
    if (opRevealed === null && !opLoading) void loadOperatorManito();
  }, [opRevealed, opLoading, loadOperatorManito]);

  // 운영 현황 팝업 안에서 연 전체 배정표는 팝업이 닫히면(뒤로 가기 포함) 함께 내려간다
  const allManitoModalOpen =
    allManitoOpen && (!allManitoFromOperator || operatorModalOpen);
  const closeAllManito = useCallback(() => {
    setAllManitoOpen(false);
    setAllManitoFromOperator(false);
  }, []);

  // 팝업 X·배경 클릭·ESC로 닫을 때는 그 안에서 연 전체 배정표도 함께 닫는다
  const closeOperatorModalAndTable = useCallback(() => {
    closeAllManito();
    onCloseOperatorModal();
  }, [closeAllManito, onCloseOperatorModal]);

  // 팝업을 열 때마다 최신 참여 현황을 다시 읽는다
  useEffect(() => {
    if (operatorModalOpen) void loadStats();
  }, [operatorModalOpen, loadStats]);

  // 홈이 보이거나 주말 수영 투표 팝업을 열 때마다 최신 투표 현황을 다시 읽는다 (김민재 님만)
  useEffect(() => {
    if (!canUseSwimVoteCard) return;
    if (isActive || swimModalOpen) void loadSwimVote();
  }, [isActive, swimModalOpen, canUseSwimVoteCard, loadSwimVote]);

  // 운영 현황 팝업 ESC 닫기 (전체 배정표가 위에 떠 있으면 그쪽이 먼저 닫힌다)
  useEffect(() => {
    if (!operatorModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !allManitoModalOpen) closeOperatorModalAndTable();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [operatorModalOpen, allManitoModalOpen, closeOperatorModalAndTable]);

  // 전체 배정표 모달도 ESC로 닫는다
  useEffect(() => {
    if (!allManitoModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAllManito();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [allManitoModalOpen, closeAllManito]);

  /** 참석자 명단을 스마트 최소 변경으로 반영 — 기존 배정은 최대한 그대로 둔다 */
  const applyOperatorPool = async () => {
    if (opParticipants.length < 2) return;
    if (
      !window.confirm(
        `참석자 ${opParticipants.length}명으로 스마트 반영할까요?\n\n기존 참석자의 마니또는 최대한 그대로 유지하고, 필요한 최소 인원만 바뀝니다.`
      )
    ) {
      return;
    }
    setOpBusy(true);
    setOpMessage("");
    try {
      const res = await fetch("/api/manito/all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participants: opParticipants, mode: "smart" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setOpMessage(data?.error || "참석자를 반영하지 못했어요.");
        return;
      }
      const ps: string[] = Array.isArray(data.participants)
        ? data.participants
        : opParticipants;
      setOpParticipants(ps);
      setOpSavedParticipants(ps);
      setOpReport({
        added: data.addedMembers || [],
        removed: data.removedMembers || [],
        changed: data.changedExisting || [],
      });
      setOpMessage(data.message || "반영 완료했어요.");
    } catch {
      setOpMessage("참석자를 반영하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setOpBusy(false);
    }
  };

  /** 마니또 공개/비공개 전환 — 배정표는 그대로 두고 전역 설정만 바꾼다 */
  const toggleOperatorReveal = async () => {
    if (opRevealed === null) return;
    setOpBusy(true);
    setOpMessage("");
    try {
      const res = await fetch("/api/manito/all", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manito_revealed: !opRevealed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setOpMessage(data?.error || "공개 상태를 바꾸지 못했어요.");
        return;
      }
      setOpRevealed(Boolean(data.manito_revealed));
      setOpMessage(data.message || "");
      // 마니또 카드 문구도 바뀔 수 있으니 홈 숫자를 조용히 다시 읽는다
      void loadStats();
    } catch {
      setOpMessage("공개 상태를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setOpBusy(false);
    }
  };

  // ── 퀵카드 정렬: 다 끝낸 카드(어워즈·롤링페이퍼)는 맨 아래로 내린다 ──
  const awardsIncomplete =
    !awardsLocked &&
    myVotesCount !== null &&
    totalQuestions > 0 &&
    myVotesCount < totalQuestions;
  const awardsCompleted =
    !awardsLocked &&
    myVotesCount !== null &&
    totalQuestions > 0 &&
    myVotesCount >= totalQuestions;
  const awardsRemaining =
    myVotesCount !== null ? Math.max(0, totalQuestions - myVotesCount) : 0;
  const rollingIncomplete =
    writtenMembersCount !== null &&
    rollingTargetTotal > 0 &&
    writtenMembersCount < rollingTargetTotal;
  const rollingRemaining =
    rollingTargetTotal - (writtenMembersCount ?? 0);
  const topNarrowCount =
    2 + (awardsCompleted ? 0 : 1) + (rollingCompleted ? 0 : 1);
  // 상단 2열 그리드가 홀수로 남으면 익명 쪽지 카드를 넓게 펼쳐 빈칸을 만들지 않는다
  const topDmWide = topNarrowCount % 2 === 1;
  // 어워즈·롤링페이퍼를 모두 끝내면 건의함·버킷리스트가 상단 맨 첫 줄로 올라온다
  const bothDone = awardsCompleted && rollingCompleted;

  // 김민재 님 전용: 숨김 테스트 계정으로 세션을 바꿔 "일반 모임원 화면"을 확인한다.
  // (모임원에게는 버튼 자체가 보이지 않고, API도 관리자만 허용한다)
  const handleEnterTestMode = async () => {
    setTestSwitching(true);
    setTestError("");
    try {
      const res = await fetch("/api/auth/test-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "enter" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setTestError(data?.error || "테스트 모드로 전환하지 못했어요.");
        setTestSwitching(false);
        return;
      }
      window.location.replace("/home");
    } catch {
      setTestError("테스트 모드로 전환하지 못했어요. 잠시 후 다시 시도해 주세요.");
      setTestSwitching(false);
    }
  };

  // 2026 어워즈 카드 — 미완료면 상단, 완료면 맨 아래로 이동
  const awardsCard = (
    <motion.button
      type="button"
      onClick={() => onNavigateTab("awards")}
      variants={homeItem}
      whileTap={cardTap}
      className={`text-left rounded-[24px] p-4 transition-all group flex flex-col justify-between min-h-[126px] border bg-gradient-to-br ${
        awardsIncomplete
          ? "from-[#FF2E93]/16 via-[#FFD600]/8 to-[#14141C] border-[#FF2E93]/45 hover:border-[#FF2E93]/70 shadow-[0_8px_26px_rgba(255,46,147,0.14)]"
          : "from-[#FFD600]/8 via-[#FFD600]/4 to-[#14141C] border-[#FFD600]/20 hover:border-[#FFD600]/40 hover:brightness-110"
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="relative w-9 h-9 rounded-xl bg-[#FFD600]/18 border border-[#FFD600]/40 flex items-center justify-center text-[#FFD600] shrink-0">
          <Trophy className="w-4 h-4" />
          {awardsIncomplete && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#FF2E93] ring-2 ring-[#1C1422] animate-pulse" />
          )}
        </div>

        <div className="flex items-center gap-1">
          {awardsLocked && (
            <span className="px-2 py-0.5 rounded-full bg-white/[0.08] text-zinc-400 text-[10px] font-black">
              🔒 오픈 예정
            </span>
          )}
          {awardsIncomplete && (
            <span className="px-2 py-0.5 rounded-full bg-[#FF2E93] text-white text-[10px] font-black tracking-tight shadow-[0_0_10px_rgba(255,46,147,0.6)]">
              투표 미완료
            </span>
          )}
          {awardsCompleted && (
            <span className="px-2 py-0.5 rounded-full bg-[#1EC8FF]/20 text-[#1EC8FF] text-[10px] font-black">
              완료 ✓
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
        </div>
      </div>
      <div className="mt-3">
        <div className="text-sm sm:text-base font-black text-white">
          2026 어워즈
        </div>
        <div
          className={`text-[11px] font-bold mt-0.5 ${
            awardsLocked
              ? "text-zinc-500"
              : awardsIncomplete
              ? "text-[#FF8EC4]"
              : awardsCompleted
              ? "text-[#1EC8FF]"
              : "text-zinc-400"
          }`}
        >
          {awardsLocked
            ? "투표 오픈 준비 중"
            : myVotesCount !== null
            ? awardsCompleted
              ? "투표 완료! 🎉"
              : `${myVotesCount}/${totalQuestions} 완료 · ${awardsRemaining}개 남음`
            : "12개 부문 투표하기"}
        </div>
      </div>
    </motion.button>
  );

  // 익명 롤링페이퍼 카드 — 미완료면 상단, 완료면 맨 아래로 이동
  const rollingCard = (
    <motion.button
      type="button"
      onClick={() => onNavigateTab("rolling")}
      variants={homeItem}
      whileTap={cardTap}
      className={`text-left rounded-[24px] p-4 transition-all group flex flex-col justify-between min-h-[126px] border bg-gradient-to-br ${
        rollingIncomplete
          ? "from-[#FF2E93]/16 via-[#8B5CF6]/10 to-[#14141C] border-[#FF2E93]/45 hover:border-[#FF2E93]/70 shadow-[0_8px_26px_rgba(255,46,147,0.14)]"
          : "from-[#8B5CF6]/8 via-[#A78BFA]/4 to-[#14141C] border-[#8B5CF6]/22 hover:border-[#A78BFA]/40 hover:brightness-110"
      }`}
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="relative w-9 h-9 rounded-xl bg-[#7C3AED]/22 border border-[#A78BFA]/45 flex items-center justify-center text-[#C4B5FD] shrink-0">
          <StickyNote className="w-4 h-4" />
          {rollingIncomplete && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#FF2E93] ring-2 ring-[#1C1422] animate-pulse" />
          )}
        </div>

        <div className="flex items-center gap-1">
          {rollingIncomplete && (
            <span className="px-2 py-0.5 rounded-full bg-[#FF2E93] text-white text-[10px] font-black tracking-tight shadow-[0_0_10px_rgba(255,46,147,0.6)]">
              작성 미완료
            </span>
          )}
          {rollingCompleted && (
            <span className="px-2 py-0.5 rounded-full bg-[#A78BFA]/20 text-[#C4B5FD] text-[10px] font-black">
              완료 ✓
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
        </div>
      </div>
      <div className="mt-3">
        <div className="text-sm sm:text-base font-black text-white">
          익명 롤링페이퍼
        </div>
        <div
          className={`text-[11px] font-bold mt-0.5 ${
            rollingIncomplete
              ? "text-[#FF8EC4]"
              : rollingCompleted
              ? "text-[#C4B5FD]"
              : "text-zinc-400"
          }`}
        >
          {writtenMembersCount !== null
            ? rollingCompleted
              ? "작성 완료! 🎉"
              : `${writtenMembersCount}/${rollingTargetTotal} 완료 · ${rollingRemaining}명 남음`
            : "하고 싶었던 말 남기기"}
        </div>
      </div>
    </motion.button>
  );

  // 2027 버킷리스트 · 익명 건의함 카드 — 어워즈·롤페 완료 여부에 따라 위아래로 자리를 옮긴다
  const suggestionCard = (
    <motion.button
      type="button"
      onClick={() => onNavigateTab("suggestions")}
      variants={homeItem}
      whileTap={cardTap}
      className="text-left rounded-[24px] bg-gradient-to-br from-[#FFD600]/8 via-[#FF7A00]/4 to-[#14141C] hover:brightness-110 border border-[#FFD600]/20 hover:border-[#FFD600]/40 p-4 transition-all group flex flex-col justify-between min-h-[126px]"
    >
      <div className="flex items-center justify-between gap-1">
        <div className="w-9 h-9 rounded-xl bg-[#FFD600]/20 border border-[#FFD600]/45 flex items-center justify-center text-[#FFD600]">
          <Lightbulb className="w-4 h-4" />
        </div>
        <div className="flex items-center gap-1">
          {suggestionCount > 0 && (
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#FFD600]/20 text-[#FFD600]">
              {suggestionCount}건
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
        </div>
      </div>
      <div className="mt-3">
        <div className="text-sm sm:text-base font-black text-white">
          익명 건의함
        </div>
        <div className="text-[11px] font-semibold text-zinc-300 mt-0.5 truncate">
          모임 운영 · 개선 의견 제안
        </div>
      </div>
    </motion.button>
  );

  const bucketCard = (
    <motion.button
      type="button"
      onClick={() => onNavigateTab("bucket")}
      variants={homeItem}
      whileTap={cardTap}
      className="text-left rounded-[24px] bg-gradient-to-br from-[#00E5FF]/8 via-[#1EC8FF]/4 to-[#14141C] hover:brightness-110 border border-[#00E5FF]/20 hover:border-[#00E5FF]/40 p-4 transition-all group flex flex-col justify-between min-h-[126px]"
    >
      <div className="flex items-center justify-between gap-1">
        <div className="w-9 h-9 rounded-xl bg-[#00E5FF]/20 border border-[#00E5FF]/45 flex items-center justify-center text-[#00E5FF]">
          <Waves className="w-4 h-4" />
        </div>
        <div className="flex items-center gap-1">
          {bucketCount > 0 && (
            <span className="text-[10px] font-black px-1.5 py-0.5 rounded-full bg-[#00E5FF]/20 text-[#00E5FF]">
              {bucketCount}개
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
        </div>
      </div>
      <div className="mt-3">
        <div className="text-sm sm:text-base font-black text-white">
          2027 버킷리스트
        </div>
        <div className="text-[11px] font-semibold text-zinc-300 mt-0.5 truncate">
          {topBucket ? `👑 ${topBucket.content}` : "내년 모임 아이디어 투표"}
        </div>
      </div>
    </motion.button>
  );

  // 익명 게시판 · 앱 오류 신고 — 다른 카드와 같은 2열(1칸) 크기로 나란히 놓는다
  const boardCard = (
    <motion.button
      type="button"
      onClick={() => onNavigateTab("board")}
      variants={homeItem}
      whileTap={cardTap}
      className="text-left rounded-[24px] bg-gradient-to-br from-[#00E5FF]/8 via-[#1EC8FF]/4 to-[#14141C] hover:brightness-110 border border-[#00E5FF]/20 hover:border-[#00E5FF]/40 p-4 transition-all group flex flex-col justify-between min-h-[126px]"
    >
      <div className="flex items-center justify-between gap-1">
        <div className="w-9 h-9 rounded-xl bg-[#00E5FF]/18 border border-[#00E5FF]/40 flex items-center justify-center text-[#00E5FF]">
          <MessageSquare className="w-4 h-4" />
        </div>
        <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
      </div>
      <div className="mt-3">
        <div className="text-sm sm:text-base font-black text-white">
          익명 게시판
        </div>
        <div className="text-[11px] font-semibold text-zinc-400 mt-0.5 truncate">
          자유롭게 수다 · 사진 공유
        </div>
      </div>
    </motion.button>
  );

  const bugCard = (
    <motion.button
      type="button"
      onClick={onOpenBugReport}
      variants={homeItem}
      whileTap={cardTap}
      className="text-left rounded-[24px] bg-gradient-to-br from-[#FF6B4A]/8 via-[#FF2E93]/4 to-[#14141C] hover:brightness-110 border border-[#FF6B4A]/22 hover:border-[#FF6B4A]/45 p-4 transition-all group flex flex-col justify-between min-h-[126px]"
    >
      <div className="flex items-center justify-between gap-1">
        <div className="w-9 h-9 rounded-xl bg-[#FF6B4A]/18 border border-[#FF6B4A]/45 flex items-center justify-center text-[#FF9B80]">
          <Bug className="w-4 h-4" />
        </div>
        <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-white group-hover:translate-x-0.5 transition-all shrink-0" />
      </div>
      <div className="mt-3">
        <div className="text-sm sm:text-base font-black text-white">
          앱 오류 신고
        </div>
        <div className="text-[11px] font-semibold text-zinc-400 mt-0.5 truncate">
          불편한 점 관리자에게
        </div>
      </div>
    </motion.button>
  );

  // 운영진(김민재·원지영) 홈에만 — 누르면 팝업으로 참여 현황 + 참석자·마니또 운영을 연다
  const opPoolChanged =
    opParticipants.length !== opSavedParticipants.length ||
    opParticipants.some((n) => !opSavedParticipants.includes(n));

  const operatorTrigger = canViewParticipation ? (
    <motion.button
      type="button"
      variants={homeItem}
      whileTap={cardTap}
      onClick={onOpenOperatorModal}
      data-testid="operator-card"
      aria-haspopup="dialog"
      aria-label="운영 현황 열기"
      className="w-full text-left rounded-[24px] border border-[#1EC8FF]/25 bg-gradient-to-br from-[#1EC8FF]/10 via-white/[0.02] to-[#14141C] px-4 py-3 transition-all hover:brightness-110 active:scale-[0.99]"
    >
      <div className="flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-[#1EC8FF]/18 border border-[#1EC8FF]/40 flex items-center justify-center text-[#1EC8FF] shrink-0">
          <UserCheck className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-black text-white leading-tight">운영 현황</p>
            <span className="px-1.5 py-px rounded-full bg-white/[0.07] border border-white/10 text-zinc-400 text-[9px] font-black shrink-0 whitespace-nowrap">
              진행자
            </span>
          </div>
          <p
            data-testid="operator-summary"
            className="mt-1 text-[11px] font-bold text-zinc-300 leading-tight truncate"
          >
            {participation ? (
              <>
                프로필{" "}
                <span className="text-[#7CEEFF]">
                  {participation.totals.profile}/{participation.totals.members}
                </span>
                {" · "}롤페{" "}
                <span className="text-[#C4B5FD]">
                  {participation.totals.rolling}/{participation.totals.members}
                </span>
                {" · "}투표{" "}
                <span className="text-[#FFE875]">
                  {participation.totals.voted}/{participation.totals.members}
                </span>
              </>
            ) : (
              "참여 현황 불러오는 중..."
            )}
          </p>
        </div>
        <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
      </div>
    </motion.button>
  ) : null;

  // ── 팝업 본문: 참여 현황 탭 ──
  const participationPanel = participation ? (
    <>
      {/* 상단 요약 — 프로필 / 롤링페이퍼 / 투표 완료 인원 (완료 기준) */}
      <div className="grid grid-cols-3 gap-1.5">
        {[
          {
            label: "프로필",
            done: participation.totals.profile,
            cls: "border-[#00E5FF]/30 bg-[#00E5FF]/12 text-[#7CEEFF]",
          },
          {
            label: "롤링페이퍼",
            done: participation.totals.rolling,
            cls: "border-[#A78BFA]/30 bg-[#A78BFA]/12 text-[#C4B5FD]",
          },
          {
            label: "투표 완료",
            done: participation.totals.voted,
            cls: "border-[#FFD600]/30 bg-[#FFD600]/12 text-[#FFE875]",
          },
        ].map((s) => (
          <div
            key={s.label}
            className={`rounded-xl border px-1.5 py-1.5 text-center ${s.cls}`}
          >
            <p className="text-[9.5px] font-extrabold opacity-80 truncate">
              {s.label}
            </p>
            <p className="text-[14px] font-black leading-tight mt-0.5">
              {s.done}
              <span className="text-[10px] font-bold opacity-60">
                /{participation.totals.members}
              </span>
            </p>
          </div>
        ))}
      </div>

      {/* 모임원별 진행 상태 — 완료 ✓ / 진행 중 n/전체 / 미시작 • */}
      <div className="mt-3 rounded-2xl overflow-hidden border border-white/[0.08]">
        <div className="grid grid-cols-[1fr_48px_48px_48px] items-center bg-white/[0.06] px-3 py-1.5">
          <span className="text-[10px] font-black text-zinc-500">모임원</span>
          <span className="text-[10px] font-black text-zinc-400 text-center">
            프로필
          </span>
          <span className="text-[10px] font-black text-zinc-400 text-center">
            롤페
          </span>
          <span className="text-[10px] font-black text-zinc-400 text-center">
            투표
          </span>
        </div>
        {participation.members.map((m) => (
          <div
            key={m.name}
            role="group"
            data-testid={`participation-row-${m.name}`}
            aria-label={`${m.name}: 프로필 ${m.profile ? "완료" : "미시작"}, 롤링페이퍼 ${progressText(m.rolling, m.rolling_count, m.rolling_total)}, 투표 ${progressText(m.voted, m.voted_count, m.total_questions)}`}
            className={`grid grid-cols-[1fr_48px_48px_48px] items-center px-3 py-1.5 border-t border-white/[0.06] ${
              m.name === currentUser.name ? "bg-[#1EC8FF]/[0.08]" : ""
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0 pr-1">
              <span
                className={`text-[13px] font-extrabold truncate ${
                  m.name === currentUser.name ? "text-[#7CEEFF]" : "text-white"
                }`}
              >
                {m.name}
              </span>
              {!m.registered && (
                <span className="shrink-0 text-[9px] font-black text-zinc-500 px-1 py-px rounded bg-white/[0.07]">
                  미가입
                </span>
              )}
            </span>
            <span
              className="flex items-center justify-center"
              data-testid={`profile-${m.name}`}
            >
              <ProgressCell done={m.profile} count={0} total={0} />
            </span>
            <span
              className="flex items-center justify-center"
              data-testid={`rolling-${m.name}`}
            >
              <ProgressCell
                done={m.rolling}
                count={m.rolling_count}
                total={m.rolling_total}
              />
            </span>
            <span
              className="flex items-center justify-center"
              data-testid={`voted-${m.name}`}
            >
              <ProgressCell
                done={m.voted}
                count={m.voted_count}
                total={m.total_questions}
              />
            </span>
          </div>
        ))}
      </div>

      {/* 범례 */}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[10px] font-bold text-zinc-400 leading-none">
        <span className="inline-flex items-center gap-1">
          <CheckCircle2 className="w-3 h-3 text-[#1EC8FF]" aria-hidden />
          완료
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-flex items-center justify-center px-1 py-[2px] rounded bg-[#FFD600]/15 border border-[#FFD600]/40 text-[#FFE875] text-[9px] font-black leading-none tabular-nums">
            n/{participation.rolling_total}
          </span>
          진행 중
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" aria-hidden />
          미시작
        </span>
      </div>
      <p className="mt-1.5 text-[10px] font-semibold text-zinc-500 leading-relaxed">
        완료 기준 · 프로필 = 3D 카드 완성 · 롤페 = 모임원{" "}
        {participation.rolling_total}명에게 한 장씩 · 투표 ={" "}
        {participation.total_questions}문항 모두 완료
      </p>
    </>
  ) : (
    <p className="py-10 text-center text-[11px] font-semibold text-zinc-500">
      참여 현황을 불러오는 중...
    </p>
  );

  // ── 팝업 본문: 참석·마니또 탭 ──
  const manitoPanel = (
    <div className="space-y-2.5">
      {/* 마니또 공개 상태 — 배정표는 건드리지 않고 전역 설정만 바뀐다 */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold text-white">
              마니또 공개 상태
            </p>
            <p className="text-[10px] font-semibold text-zinc-500 mt-0.5 leading-snug">
              {opRevealed === null
                ? "불러오는 중..."
                : opRevealed
                ? "지금은 모두 자기 마니또를 볼 수 있어요"
                : "지금은 모임원 화면에서 볼 수 없어요"}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black whitespace-nowrap ${
                opRevealed
                  ? "bg-[#1EC8FF]/20 text-[#7CEEFF]"
                  : "bg-white/[0.08] text-zinc-400"
              }`}
            >
              {opRevealed ? "🔓 공개 중" : "🔒 비공개"}
            </span>
            <button
              type="button"
              disabled={opBusy || opRevealed === null}
              onClick={toggleOperatorReveal}
              className="px-2.5 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.16] border border-white/12 text-[10.5px] font-black text-white whitespace-nowrap active:scale-95 transition-all disabled:opacity-50"
            >
              {opRevealed ? "비공개로" : "공개하기"}
            </button>
          </div>
        </div>
      </div>

      {/* 송년회 참석자 토글 — 파랑 참석 / 회색 취소선 불참 */}
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-extrabold text-white">
            송년회 참석자
          </p>
          <span className="text-[10px] font-black text-[#7CEEFF]">
            {opParticipants.length}/{ALLOWED_MEMBERS.length}명
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {ALLOWED_MEMBERS.map((name) => {
            const on = opParticipants.includes(name);
            return (
              <button
                key={name}
                type="button"
                disabled={opBusy || opRevealed === null}
                aria-pressed={on}
                aria-label={`${name} ${on ? "참석" : "불참"}`}
                onClick={() =>
                  setOpParticipants((prev) =>
                    on ? prev.filter((n) => n !== name) : [...prev, name]
                  )
                }
                className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-all active:scale-95 disabled:opacity-60 ${
                  on
                    ? "bg-[#1EC8FF] text-black border-[#1EC8FF] shadow-[0_2px_10px_rgba(30,200,255,0.35)]"
                    : "bg-white/[0.04] text-zinc-500 border-white/10 line-through decoration-zinc-500 decoration-[1.5px]"
                }`}
              >
                {name}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[9.5px] font-semibold text-zinc-500">
          불참으로 둔 사람은 마니또 배정에서 빠져요
        </p>

        {opPoolChanged && (
          <button
            type="button"
            disabled={opBusy || opParticipants.length < 2}
            onClick={applyOperatorPool}
            className="mt-2 w-full py-2 rounded-full bg-[#FFD600] text-black text-[11.5px] font-black active:scale-[0.98] transition-all disabled:opacity-50"
          >
            {opBusy
              ? "반영 중..."
              : `참석자 ${opParticipants.length}명 스마트 반영 (최소 인원만 변경)`}
          </button>
        )}

        {opReport && (
          <div className="mt-2 rounded-xl bg-black/35 border border-white/[0.08] px-2.5 py-2 space-y-0.5">
            {opReport.added.length > 0 && (
              <p className="text-[10px] font-bold text-[#7CEEFF]">
                추가: {opReport.added.join(", ")}
              </p>
            )}
            {opReport.removed.length > 0 && (
              <p className="text-[10px] font-bold text-[#FF9B80]">
                제외: {opReport.removed.join(", ")}
              </p>
            )}
            <p className="text-[10px] font-bold text-zinc-400">
              기존 배정 변경:{" "}
              {opReport.changed.length > 0 ? opReport.changed.join(", ") : "없음"}
            </p>
          </div>
        )}
      </div>

      {opMessage && (
        <p className="px-1 text-[10px] font-bold text-[#FFE875] leading-snug">
          {opMessage}
        </p>
      )}

      {/* 전체 배정표 — 스포일러 방지로 기본 숨김 */}
      <button
        type="button"
        onClick={handleOpenAllManito}
        className="w-full py-2 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10.5px] font-black text-zinc-300 flex items-center justify-center gap-1.5 transition-all"
      >
        <ListChecks className="w-3.5 h-3.5 text-[#1EC8FF]" />
        전체 마니또 배정표 보기 (스포일러)
      </button>
    </div>
  );

  // ── 운영 현황 팝업(모달) — 배경 클릭·ESC·뒤로 가기로 닫힌다 ──
  const operatorModal = canViewParticipation ? (
    <AnimatePresence>
      {operatorModalOpen && (
        <motion.div
          key="operator-modal"
          data-testid="operator-modal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={closeOperatorModalAndTable}
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="운영 현황"
            initial={{ opacity: 0, y: 28, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88dvh] flex flex-col overflow-hidden rounded-[30px] bg-[#14141B] border border-[#1EC8FF]/30 shadow-[0_24px_60px_rgba(0,0,0,0.8)]"
          >
            {/* 상단 고정 헤더 + 닫기(X) + 탭 */}
            <div className="shrink-0 px-4 pt-4 pb-3 border-b border-white/[0.07]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#1EC8FF]/18 border border-[#1EC8FF]/40 flex items-center justify-center text-[#1EC8FF] shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base font-black text-white leading-tight">
                      운영 현황
                    </h3>
                    <p className="text-[10.5px] font-semibold text-zinc-400 leading-tight mt-0.5">
                      김민재·원지영만 볼 수 있어요
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeOperatorModalAndTable}
                  aria-label="운영 현황 닫기"
                  className="w-9 h-9 rounded-full bg-white/[0.08] hover:bg-white/15 flex items-center justify-center text-zinc-300 shrink-0 active:scale-95 transition-all"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 탭 — 참여 현황 / 참석·마니또 */}
              <div className="mt-3 grid grid-cols-2 gap-1 p-1 rounded-full bg-black/35 border border-white/10">
                <button
                  type="button"
                  onClick={() => setOperatorTab("participation")}
                  aria-pressed={operatorTab === "participation"}
                  className={`py-1.5 rounded-full text-[11.5px] font-black transition-all ${
                    operatorTab === "participation"
                      ? "bg-white text-black shadow-[0_2px_10px_rgba(0,0,0,0.4)]"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  참여 현황
                </button>
                <button
                  type="button"
                  onClick={openOperatorManitoTab}
                  aria-pressed={operatorTab === "manito"}
                  className={`py-1.5 rounded-full text-[11.5px] font-black transition-all ${
                    operatorTab === "manito"
                      ? "bg-white text-black shadow-[0_2px_10px_rgba(0,0,0,0.4)]"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  참석·마니또
                </button>
              </div>
            </div>

            {/* 내부 스크롤 본문 */}
            <div
              data-testid="operator-modal-body"
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]"
            >
              {operatorTab === "participation" ? participationPanel : manitoPanel}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  ) : null;

  return (
    <motion.div
      className="space-y-4 pb-8"
      variants={homeContainer}
      initial="hidden"
      animate="show"
    >
      {/* ================= 0. TOP LIVE AWARDS BROADCAST BANNER (관리자가 공개한 live_banner_open=true 일 때만 표시) ================= */}
      {liveBannerOpen && (
        <motion.div
          variants={homeItem}
          className="relative overflow-hidden rounded-[26px] bg-gradient-to-r from-[#2A0D1C] via-[#171426] to-[#0B2235] border-2 border-[#FF2E54]/55 p-4 sm:p-5 shadow-[0_16px_46px_rgba(255,46,84,0.28)]"
        >
          <div className="pointer-events-none absolute -top-12 -left-10 w-44 h-44 rounded-full bg-[#FF2E54]/25 blur-[64px]" />
          <div className="pointer-events-none absolute -bottom-12 -right-10 w-44 h-44 rounded-full bg-[#1EC8FF]/22 blur-[64px]" />

          <div className="relative z-10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF2E54]/25 border border-[#FF2E54]/55 text-[11px] font-black tracking-wider text-[#FF859C]">
                <span className="w-2 h-2 rounded-full bg-[#FF2E54] animate-pulse" />
                {liveBannerOpen ? "LIVE NOW" : "LIVE 준비 (진행자 전용)"}
              </span>
              {isLiveController && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFD600]/18 border border-[#FFD600]/45 text-[10px] font-black text-[#FFE875]">
                  {liveBannerOpen
                    ? "👑 진행자 · 전체 공개 중"
                    : "🔒 일반 멤버 비공개"}
                </span>
              )}
            </div>

            <div className="space-y-0.5">
              <h2 className="text-lg sm:text-xl font-black text-white leading-snug break-keep">
                {isLiveController
                  ? "2026 SPLASH 어워즈 실시간 발표 진행하기"
                  : "2026 SPLASH 어워즈 발표가 시작됐어요! 🏆"}
              </h2>
              <p className="text-xs sm:text-sm font-semibold text-zinc-300 break-keep">
                {isLiveController
                  ? "김민재·원지영 전용 컨트롤 모드로 모든 멤버 폰을 함께 넘길 수 있어요"
                  : "진행자 화면과 실시간으로 연동되어 다 같이 결과를 구경할 수 있어요!"}
              </p>
            </div>

            <div className="pt-0.5">
              <Link
                href="/present/live"
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#FF2E54] to-[#FF7A00] text-white font-black text-sm shadow-[0_8px_24px_rgba(255,46,84,0.4)] hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
              >
                <Radio className="w-4 h-4" />
                <span>
                  {isLiveController
                    ? "진행자 라이브 입장"
                    : "어워즈 발표 실시간 같이 보기"}
                </span>
                <ChevronRight className="w-4 h-4 stroke-[2.6]" />
              </Link>
            </div>
          </div>
        </motion.div>
      )}

      {/* ================= 1. HERO PARTY SCHEDULE & NAVER MAP ================= */}
      <motion.div
        variants={homeItem}
        className="relative rounded-[28px] overflow-hidden bg-gradient-to-br from-[#1EC8FF]/22 via-[#00E5FF]/14 to-[#14141C] border border-white/12 p-5 sm:p-6 shadow-[0_18px_48px_rgba(0,0,0,0.55)]"
      >
        <div className="pointer-events-none absolute -top-20 -right-16 w-56 h-56 rounded-full bg-[#1EC8FF]/18 blur-[80px]" />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2">
              <span
                className={`px-2.5 py-1 rounded-full font-display text-[11px] font-black tracking-wide ${
                  dday.isToday
                    ? "bg-[#FFD600] text-black shadow-[0_0_16px_rgba(255,214,0,0.5)]"
                    : "bg-[#1EC8FF] text-black"
                }`}
              >
                {dday.label}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold tracking-widest uppercase text-zinc-300">
                <Sparkles className="w-3 h-3 text-[#1EC8FF]" />
                2026 SPLASH
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white leading-tight pt-1">
              {currentUser.name}님, 환영해요!
            </h2>
            <p className="text-xs sm:text-sm text-zinc-300">
              수영모임 송년회 어워즈에 오신 걸 환영합니다 🏊‍♂️
            </p>
          </div>
        </div>

        {/* Venue & Time Card with Circular Map Emoji Button */}
        <div className="relative z-10 mt-5 rounded-2xl bg-black/45 backdrop-blur-md border border-white/12 px-4 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="text-[11px] font-extrabold text-[#1EC8FF] tracking-wide">
              송년회 일시 · 장소
            </div>
            <div className="text-sm sm:text-base font-black text-white truncate">
              {PARTY_EVENT.dateLabel}
            </div>
            <div className="text-xs sm:text-sm font-bold text-zinc-300 truncate">
              {PARTY_EVENT.venueName}{" "}
              <span className="text-zinc-400 font-semibold">
                ({PARTY_EVENT.venueSub})
              </span>
            </div>
          </div>

          <a
            href={PARTY_EVENT.naverMapUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="네이버지도에서 산카이 숙대입구점 위치 보기"
            title="네이버지도에서 산카이 숙대입구점 위치 보기"
            className="w-12 h-12 rounded-full bg-white hover:scale-105 active:scale-95 flex items-center justify-center shrink-0 transition-all shadow-[0_6px_20px_rgba(0,0,0,0.45)] ring-2 ring-white/20"
          >
            {/* Iconic Naver Map Pin SVG */}
            <svg
              viewBox="0 0 40 40"
              className="w-8 h-8"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="naverMapPinGrad"
                  x1="6"
                  y1="4"
                  x2="34"
                  y2="36"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stopColor="#03C75A" />
                  <stop offset="55%" stopColor="#00C49A" />
                  <stop offset="100%" stopColor="#1B7BFF" />
                </linearGradient>
              </defs>
              <path
                d="M20 3C12.268 3 6 9.268 6 17C6 26.8 18.2 36.2 19.35 37.05C19.73 37.33 20.27 37.33 20.65 37.05C21.8 36.2 34 26.8 34 17C34 9.268 27.732 3 20 3Z"
                fill="url(#naverMapPinGrad)"
              />
              <circle cx="20" cy="17" r="9" fill="#FFFFFF" />
              <path
                d="M22.25 17.52L17.95 11.4H15.2V22.6H17.95V16.48L22.25 22.6H25V11.4H22.25V17.52Z"
                fill="#03C75A"
              />
            </svg>
          </a>
        </div>
      </motion.div>

      {/* Home Screen Install Guide (auto-hides once installed as standalone app) */}
      <motion.div variants={homeItem}>
        <InstallAppGuideButton />
      </motion.div>

      {/* ================= 1-B. TEST MODE (김민재 님에게만) ================= */}
      {currentUser.is_admin && (
        <motion.div variants={homeItem}>
          <button
            type="button"
            onClick={handleEnterTestMode}
            disabled={testSwitching}
            className="w-full rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] active:scale-[0.99] border border-white/12 px-4 py-3 flex items-center gap-3 text-left transition-all disabled:opacity-60"
          >
            <div className="w-9 h-9 rounded-xl bg-[#FFD600]/15 border border-[#FFD600]/35 flex items-center justify-center shrink-0 text-base">
              🧪
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                {testSwitching
                  ? "일반 모임원 화면으로 전환 중..."
                  : "일반 모임원 화면으로 테스트"}
              </p>
              <p className="text-[10px] sm:text-[11px] text-zinc-400 font-semibold truncate">
                모임원에게는 보이지 않아요 · 한 번 누르면 바로 전환
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" />
          </button>
          {testError && (
            <p className="mt-1.5 px-1 text-[11px] font-bold text-[#FF2E93]">
              {testError}
            </p>
          )}
        </motion.div>
      )}

      {/* 첫 데이터가 오기 전에는 카드 자리만 잡아 두고, 값을 받은 뒤 한 번에 그린다 */}
      {!initialLoaded && <HomeStatsSkeleton />}

      {/* 마니또 카드 ~ 카드 그리드 — 첫 응답이 오기 전에는 화면에 그리지 않는다 */}
      <div className={initialLoaded ? "space-y-4" : "hidden"}>
        {/* ================= 2. MY MANITO PRIVACY CARD ================= */}
        {(!manitoExcluded || canViewAllManito || manitoLocked) && (
          <motion.div
            variants={homeItem}
            className={`rounded-[24px] border p-4 ${
              manitoLocked
                ? "bg-gradient-to-r from-white/[0.05] via-white/[0.03] to-[#14141A] border-white/12"
                : "bg-gradient-to-r from-[#FFD600]/10 via-[#1EC8FF]/6 to-[#14141A] border-[#FFD600]/22"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                    manitoLocked
                      ? "bg-white/[0.06] border-white/15 text-zinc-400"
                      : "bg-[#FFD600]/20 border-[#FFD600]/40 text-[#FFD600]"
                  }`}
                >
                  {manitoLocked ? (
                    <Lock className="w-5 h-5" />
                  ) : (
                    <Gift className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    className={`text-[11px] font-extrabold ${
                      manitoLocked ? "text-zinc-400" : "text-[#FFD600]"
                    }`}
                  >
                    2026 송년회 마니또 (당일 선물 대상)
                  </p>
                  {manitoLocked ? (
                    <div className="mt-0.5 space-y-0.5">
                      <p className="text-xs sm:text-sm font-bold text-zinc-300">
                        🔒 마니또는 아직 비공개예요
                      </p>
                      <p className="text-[11px] text-zinc-500 leading-relaxed">
                        불참자 확정 후 공개될 예정이에요 · 관리자 공개 후 확인할 수 있어요
                      </p>
                    </div>
                  ) : manitoExcluded ? (
                    <p className="text-xs font-bold text-zinc-400 mt-0.5">
                      현재 불참 처리되어 배정 대상에서 제외됨
                    </p>
                  ) : manitoVisible && manitoName ? (
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="text-base sm:text-lg font-black text-white">
                        {manitoName}님
                      </span>
                      <button
                        type="button"
                        onClick={() => onStartAnonymousChat(manitoName)}
                        className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#1EC8FF] text-black inline-flex items-center gap-1 hover:brightness-110"
                      >
                        <Send className="w-3 h-3" />
                        익명 쪽지
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs sm:text-sm font-bold text-zinc-300 mt-0.5 truncate">
                      {manitoRevealedOnce
                        ? "눌러서 내 마니또를 다시 확인하세요"
                        : "버튼을 눌러 내 마니또를 확인하세요!"}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {canViewAllManito && (
                  <button
                    type="button"
                    onClick={handleOpenAllManito}
                    className="px-3 py-2 rounded-full text-xs font-extrabold flex items-center gap-1 bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-zinc-100 transition-all whitespace-nowrap"
                  >
                    <ListChecks className="w-3.5 h-3.5 text-[#1EC8FF]" />
                    전체표
                  </button>
                )}
                {!manitoExcluded && !manitoLocked && (
                  <button
                    type="button"
                    disabled={manitoLoading}
                    onClick={handleToggleManito}
                    className={`px-3.5 py-2 rounded-full text-xs font-black flex items-center gap-1.5 transition-all shrink-0 whitespace-nowrap ${
                      manitoVisible
                        ? "bg-white/12 text-zinc-200 border border-white/15"
                        : "bg-[#FFD600] text-black shadow-[0_4px_16px_rgba(255,214,0,0.3)] hover:brightness-110"
                    }`}
                  >
                    {manitoLoading ? (
                      "확인 중..."
                    ) : manitoVisible ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        숨기기
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        확인하기
                      </>
                    )}
                  </button>
                )}
              </div>
              </div>

            {/* 선물 예산 안내 */}
            <div
              className={`mt-3 pt-2.5 border-t flex items-center gap-1.5 ${
                manitoLocked ? "border-white/10" : "border-[#FFD600]/20"
              }`}
            >
              <Gift
                className={`w-3.5 h-3.5 shrink-0 ${
                  manitoLocked ? "text-zinc-500" : "text-[#FFD600]"
                }`}
              />
              <p
                className={`text-xs font-extrabold ${
                  manitoLocked ? "text-zinc-400" : "text-[#FFD600]"
                }`}
              >
                선물 예산은 2만원 내외예요
              </p>
            </div>
          </motion.div>
        )}

        {/* ================= 2-B. 운영진 전용 카드 (김민재·원지영 홈에만) ================= */}
        {operatorTrigger}

        {/* ================= 2-C. 주말 수영 투표 테스트 카드 (김민재 홈에만) ================= */}
        {canUseSwimVoteCard && (
          <motion.div variants={homeItem}>
            <SwimVoteHomeCard data={swimVote.data} onOpen={onOpenSwimModal} />
          </motion.div>
        )}

        {/* ================= 3. QUICK SHORTCUT BENTO GRID ================= */}
        <div className="grid grid-cols-2 gap-3">
          {/* 어워즈·롤링페이퍼 모두 완료 → 건의함·버킷리스트를 제일 위 첫 줄로 */}
          {bothDone && (
            <>
              {suggestionCard}
              {bucketCard}
            </>
          )}

          {/* Members Card Shortcut */}
          <motion.button
            type="button"
            onClick={() => onNavigateTab("members")}
            variants={homeItem}
            whileTap={cardTap}
            className="text-left rounded-[24px] bg-gradient-to-br from-[#1EC8FF]/8 via-[#1EC8FF]/4 to-[#14141C] hover:brightness-110 border border-[#1EC8FF]/20 hover:border-[#1EC8FF]/40 p-4 transition-all group flex flex-col justify-between min-h-[126px]"
          >
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-xl bg-[#1EC8FF]/18 border border-[#1EC8FF]/40 flex items-center justify-center text-[#1EC8FF]">
                <Layers className="w-4 h-4" />
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
            </div>
            <div className="mt-3">
              <div className="text-sm sm:text-base font-black text-white">
                멤버카드
              </div>
              <div className="text-[11px] font-semibold text-zinc-400 mt-0.5">
                {completedMembers !== null
                  ? `프로필 완성 ${completedMembers}/${totalMembers}명`
                  : `${ALLOWED_MEMBERS.length}명 3D 프로필 구경`}
              </div>
            </div>
          </motion.button>

          {/* Awards Shortcut — 미완료면 상단에 노출 */}
          {!awardsCompleted && awardsCard}

          {/* Rolling Paper Shortcut — 미완료면 상단에 노출 */}
          {!rollingCompleted && rollingCard}

          {/* Anonymous DM Shortcut */}
          <motion.button
            type="button"
            onClick={() => onNavigateTab("messages")}
            variants={homeItem}
            whileTap={cardTap}
            className={`text-left rounded-[24px] bg-gradient-to-br from-[#FF2E93]/8 via-[#FF2E93]/4 to-[#14141C] hover:brightness-110 border border-[#FF2E93]/20 hover:border-[#FF2E93]/40 p-4 transition-all group flex flex-col justify-between min-h-[126px] ${
              topDmWide ? "col-span-2" : ""
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="relative w-9 h-9 rounded-xl bg-[#FF2E93]/18 border border-[#FF2E93]/45 flex items-center justify-center text-[#FF7AB8]">
                <MessageCircle className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF2E93] text-white text-[10px] font-black flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </div>
              <ChevronRight className="w-4 h-4 text-zinc-500 group-hover:text-white group-hover:translate-x-0.5 transition-all" />
            </div>
            <div className="mt-3">
              <div className="text-sm sm:text-base font-black text-white">
                익명 쪽지
              </div>
              <div className="text-[11px] font-semibold text-zinc-400 mt-0.5">
                {unreadCount > 0
                  ? `새 쪽지 ${unreadCount}개 도착!`
                  : "익명에 기대어 아무말 대잔치"}
              </div>
            </div>
          </motion.button>
        </div>

        {/* 익명 게시판 | 오류 신고 — 다른 카드와 같은 2열(1칸) 크기로 나란히 */}
        <div className="grid grid-cols-2 gap-3">
          {boardCard}
          {bugCard}
        </div>

        {/* 2027 Bucket List & Anonymous Suggestion Box (2-Col Bento Row) — 어워즈·롤페 미완료 시에만 아래에 둔다 */}
        {!bothDone && (
          <div className="grid grid-cols-2 gap-3">
            {suggestionCard}
            {bucketCard}
          </div>
        )}

        {/* 다 끝낸 카드 (어워즈·롤링페이퍼) — 맨 아래로 이동 */}
        {(awardsCompleted || rollingCompleted) && (
          <div
            className={`grid gap-3 ${
              awardsCompleted && rollingCompleted ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            {awardsCompleted && awardsCard}
            {rollingCompleted && rollingCard}
          </div>
        )}
      </div>

      {/* Full Manito Table Modal (strictly 김민재 & 원지영 only) */}
      <AnimatePresence>
        {allManitoModalOpen && canViewAllManito && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeAllManito}
            className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[84vh] overflow-y-auto rounded-[28px] bg-[#14141A] border border-[#FFD600]/35 p-5 shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-extrabold text-[#FFD600]">
                    진행자 전용 (김민재 · 원지영)
                  </div>
                  <h3 className="text-lg font-black text-white">
                    🎁 {allManitoList.length || 12}명 마니또 전체 매칭표
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeAllManito}
                  aria-label="전체 마니또 배정표 닫기"
                  className="w-8 h-8 rounded-full bg-white/[0.08] flex items-center justify-center text-zinc-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {allManitoLoading ? (
                <div className="py-10 text-center text-xs text-zinc-400">
                  불러오는 중...
                </div>
              ) : (
                <div className="space-y-1.5">
                  {allManitoList.map((row) => (
                    <div
                      key={row.giver_name}
                      className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-white">
                          {row.giver_name}
                        </span>
                        <span className="text-zinc-500 text-xs">→</span>
                        <span className="font-black text-[#FFD600]">
                          {row.receiver_name}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          row.revealed
                            ? "bg-[#1EC8FF]/18 text-[#1EC8FF]"
                            : "bg-white/[0.06] text-zinc-500"
                        }`}
                      >
                        {row.revealed ? "확인함" : "미확인"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 운영 현황 팝업 */}
      {operatorModal}

      {/* 주말 수영 투표 팝업 (김민재 님 전용 테스트) */}
      {canUseSwimVoteCard && (
        <SwimVoteModal
          open={swimModalOpen}
          onClose={onCloseSwimModal}
          currentUserName={currentUser.name}
          data={swimVote.data}
          loading={swimVote.loading}
          error={swimVote.error}
          onToggle={swimVote.toggle}
          onReset={swimVote.reset}
        />
      )}
    </motion.div>
  );
}
