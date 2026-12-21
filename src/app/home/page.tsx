"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  Beer,
  Bell,
  Home,
  KeyRound,
  Layers,
  LayoutGrid,
  Lightbulb,
  Lock,
  LogOut,
  MessageCircle,
  MessageSquare,
  Settings,
  StickyNote,
  Trophy,
  UserPen,
  Waves,
  X,
} from "lucide-react";
import { MainHomeTab } from "@/components/tabs/MainHomeTab";
import { BucketListTab } from "@/components/tabs/BucketListTab";
import { SuggestionsTab } from "@/components/tabs/SuggestionsTab";
import { MembersTab } from "@/components/tabs/MembersTab";
import { AwardsTab } from "@/components/tabs/AwardsTab";
import { RollingPaperTab } from "@/components/tabs/RollingPaperTab";
import { BoardTab } from "@/components/tabs/BoardTab";
import { MessagesTab } from "@/components/tabs/MessagesTab";
import { PartyMiniGamesStage } from "@/components/present/PartyMiniGamesStage";
import { BugReportModal } from "@/components/BugReportModal";
import { PinInput } from "@/components/PinInput";
import { ForcePinResetModal } from "@/components/ForcePinResetModal";
import { BIRTH_YEARS, TEST_MEMBER_NAME } from "@/lib/constants";
import { withInstallQuery } from "@/lib/installQuery";
import { useHorizontalSwipe } from "@/lib/useHorizontalSwipe";
import { scrollAppToTop } from "@/lib/appScroll";
import type { AdminNotice, BugReport, PublicPost, PublicThreadSummary, PublicUser } from "@/lib/types";

/** 더보기 안 3개 탭 — 위 3-Menu Switcher와 같은 순서 */
const MORE_TABS = ["bucket", "suggestions", "games"] as const;
type MoreTabId = (typeof MORE_TABS)[number];

/** 스와이프 방향에 맞춰 카드가 살짝 밀려 들어오는 전환 */
const MORE_PANEL_SLIDE = {
  enter: (dir: number) => ({ opacity: 0, x: dir >= 0 ? 26 : -26 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: number) => ({ opacity: 0, x: dir >= 0 ? -26 : 26 }),
};

const MBTI_TYPES = [
  "ENFP", "ENFJ", "ENTP", "ENTJ",
  "ESFP", "ESFJ", "ESTP", "ESTJ",
  "INFP", "INFJ", "INTP", "INTJ",
  "ISFP", "ISFJ", "ISTP", "ISTJ",
] as const;

type TabId =
  | "main"
  | "members"
  | "awards"
  | "rolling"
  | "board"
  | "messages"
  | "bucket"
  | "suggestions"
  | "games";

/** 지금 화면이 게시판 탭인지 (ref 값 비교를 헬퍼로 분리해 타입 좁힘 간섭을 피한다) */
const isBoardTab = (tab: TabId) => tab === "board";

/**
 * 종 알림에 뜨는 댓글 알림의 종류
 * - post_comment: 내가 쓴 글에 다른 사람이 단 댓글(기존)
 * - reply_to_my_comment: 내가 쓴 댓글에 다른 사람이 단 대댓글
 * - comment_after_mine: 내가 댓글을 단 글에서 내 댓글보다 뒤에 다른 사람이 단 새 댓글
 */
type CommentAlertReason =
  | "post_comment"
  | "reply_to_my_comment"
  | "comment_after_mine";

/** 댓글 알림 하나 — 종 알림 목록에 쓰인다 */
interface CommentAlert {
  id: string;
  postId: string;
  postExcerpt: string;
  authorNickname: string;
  authorEmoji: string;
  content: string;
  createdAt: string;
  isNew: boolean;
  reason: CommentAlertReason;
  /** 알림을 눌렀을 때 게시판에서 바로 스크롤할 댓글 id (그 댓글이 달린 위치) */
  commentId: string;
}

/** 댓글 알림 종류별 상단 배너 문구 */
function commentBannerTitle(reason: CommentAlertReason): string {
  if (reason === "reply_to_my_comment") return "💬 내 댓글에 대댓글이 달렸어요";
  if (reason === "comment_after_mine") return "💬 내 댓글 아래에 새 댓글이 달렸어요";
  return "💬 내 글에 새 댓글이 달렸어요";
}

/** 종 알림 목록에 보이는 공지 하나 */
interface NoticeItem {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  isNew: boolean;
}

/**
 * 원지영 님에게 한 번만 보여 주는 `운영 현황` 기능 안내 — 종(🔔) 목록 맨 위에 뜬다.
 * 종을 열어 읽으면 다시 뜨지 않는다 (기기별 localStorage, 기존 종 알림과 같은 방식).
 */
const OPERATOR_GUIDE = {
  id: "operator-guide-v1",
  title: "홈에 '운영 현황' 버튼이 생겼어요",
  content:
    "모임원 참여 현황(프로필·롤페·투표)과 송년회 참석자·마니또 관리를 홈에서 팝업으로 바로 확인할 수 있어요. 눌러서 열어 보세요.",
} as const;
const operatorGuideSeenKey = (userId: string) =>
  `splash_operator_guide_seen_v1_${userId}`;
/** 이 기기에서 운영 현황 기능 안내를 이미 읽었는지 (저장소를 못 읽으면 아직 안 본 것으로 친다) */
function hasReadOperatorGuide(userId: string): boolean {
  try {
    return localStorage.getItem(operatorGuideSeenKey(userId)) === "1";
  } catch {
    return false;
  }
}

/** 종 알림 목록에 보이는 오류 신고 하나 — 관리자에게만 */
interface BugAlertItem {
  id: string;
  screen: string;
  content: string;
  reporterNickname: string;
  createdAt: string;
  isNew: boolean;
}

/** 상단 새 소식 배너 — 공지를 먼저, 그다음 댓글(내 글·내 댓글), 관리자면 오류 신고 */
type AlertBanner =
  | { kind: "notice"; sig: string; title: string; content: string }
  | {
      kind: "comment";
      sig: string;
      count: number;
      author: string;
      title: string;
      postId: string;
      commentId: string;
    }
  | { kind: "bug"; sig: string; count: number; screen: string; preview: string };

/** 저장된 "마지막으로 본 시각"을 ms로 읽는다. 없거나 깨졌으면 null. */
function readSeenAt(key: string): number | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = Date.parse(raw);
    return Number.isNaN(parsed) ? null : parsed;
  } catch {
    return null;
  }
}

/** "마지막으로 본 시각"을 지금으로 저장한다. */
function writeSeenNow(key: string): number {
  const now = Date.now();
  try {
    localStorage.setItem(key, new Date(now).toISOString());
  } catch {
    // 저장할 수 없으면 이번 세션 동안만 기준을 돌린다
  }
  return now;
}

/** 긴 글을 알림 목록에 넣기 좋은 한 줄로 줄인다 */
function excerpt(text: string, max = 46): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

/**
 * 내 댓글에 달린 다른 사람의 소식을 최근 것부터 모은다.
 * - 내가 쓴 글에 달린 댓글 → `내 글 댓글`
 * - 내가 쓴 댓글에 달린 대댓글 → `내 댓글에 대댓글`
 * - 내가 댓글을 단 글(남의 글)에서 내 댓글보다 뒤에 달린 다른 사람의 새 댓글 → `내 댓글 아래 새 댓글`
 * 본인이 쓴 댓글·대댓글은 알림에서 빠지고, 같은 댓글은 한 종류로만 알린다.
 * 각 종류별 최대 8개.
 */
function collectCommentAlerts(
  posts: PublicPost[],
  seenAt: number,
  onBoard: boolean
): CommentAlert[] {
  const alerts: CommentAlert[] = [];
  for (const post of posts) {
    const comments = post.comments || [];
    const myComments = comments.filter((c) => c.is_mine);
    // 내가 쓴 최상위 댓글 id — 대댓글은 여기에 연결된다
    const myTopLevelIds = new Set(
      myComments.filter((c) => !c.parent_id).map((c) => c.id)
    );
    for (const comment of comments) {
      if (comment.is_mine) continue;
      const createdMs = Date.parse(comment.created_at);
      let reason: CommentAlertReason | null = null;
      if (post.is_mine) {
        // 기존: 내 글에 달린 댓글·대댓글 (다른 알림과 겹치지 않게 여기서만 알린다)
        reason = "post_comment";
      } else if (comment.parent_id && myTopLevelIds.has(comment.parent_id)) {
        // 내 댓글에 대댓글이 달린 경우
        reason = "reply_to_my_comment";
      } else if (myComments.some((m) => createdMs > Date.parse(m.created_at))) {
        // 내가 댓글 단 글에서 내 댓글보다 뒤에 달린 새 댓글
        reason = "comment_after_mine";
      }
      if (!reason) continue;
      alerts.push({
        id: comment.id,
        postId: post.id,
        postExcerpt: excerpt(post.title || post.content),
        authorNickname: comment.author_nickname,
        authorEmoji: comment.author_emoji,
        content: comment.content,
        createdAt: comment.created_at,
        isNew: !onBoard && createdMs > seenAt,
        reason,
        commentId: comment.id,
      });
    }
  }
  alerts.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const postAlerts = alerts.filter((a) => a.reason === "post_comment").slice(0, 8);
  const myCommentAlerts = alerts.filter((a) => a.reason !== "post_comment").slice(0, 8);
  return [...postAlerts, ...myCommentAlerts];
}

/** 알림 목록의 시간 표시 */
function formatAlertTimeAgo(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "방금 전";
  if (mins < 60) return `${mins}분 전`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}일 전`;
  return new Date(iso).toLocaleDateString("ko-KR", {
    month: "short",
    day: "numeric",
  });
}

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("main");
  const [chatTarget, setChatTarget] = useState<string | null>(null);
  const [jumpThreadId, setJumpThreadId] = useState<string | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  // 운영진(김민재·원지영) 홈의 `운영 현황` 팝업 — 열림 상태와 히스토리 칸은 홈이 관리한다
  const [operatorModalOpen, setOperatorModalOpen] = useState(false);
  // 김민재 님 전용 `주말 수영 투표` 팝업 — 운영 현황 팝업과 같은 방식으로 히스토리 한 칸을 쓴다
  const [swimModalOpen, setSwimModalOpen] = useState(false);

  // Live incoming message notification state
  const [unreadCount, setUnreadCount] = useState(0);
  // 익명 게시판 새 글 배지 — 마지막으로 게시판을 본 뒤 다른 사람이 올린 글 수
  const [boardUnreadCount, setBoardUnreadCount] = useState(0);
  // 종(🔔) 알림 — 내 글 댓글 + 운영진 공지
  const [commentAlerts, setCommentAlerts] = useState<CommentAlert[]>([]);
  const [commentUnreadCount, setCommentUnreadCount] = useState(0);
  const [noticeItems, setNoticeItems] = useState<NoticeItem[]>([]);
  const [noticeUnreadCount, setNoticeUnreadCount] = useState(0);
  // 관리자 전용 — 미해결 앱 오류 신고(관리자 종 알림)
  const [bugAlerts, setBugAlerts] = useState<BugAlertItem[]>([]);
  const [bugUnreadCount, setBugUnreadCount] = useState(0);
  const [bugOpenTotal, setBugOpenTotal] = useState(0);
  const seenBugIdsRef = useRef<Set<string> | null>(null);
  const [bugReportOpen, setBugReportOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  // 종·배너의 댓글 알림을 누르면 게시판에서 그 글·댓글 위치로 바로 내려간다
  const [boardJump, setBoardJump] = useState<{
    postId: string;
    commentId: string | null;
    nonce: number;
  } | null>(null);
  // 원지영 님 전용 — `운영 현황` 팝업이 생겼다는 종 안내 (읽으면 다시 안 뜬다)
  // 읽음 여부는 기기 localStorage에 있고, 이번에 연 종에서만 "새 기능" 강조를 유지한다
  const [operatorGuideJustRead, setOperatorGuideJustRead] = useState(false);
  const bellWrapRef = useRef<HTMLDivElement | null>(null);
  const [alertBanner, setAlertBanner] = useState<AlertBanner | null>(null);
  const alertBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenCommentIdsRef = useRef<Set<string> | null>(null);
  const seenNoticeIdsRef = useRef<Set<string> | null>(null);
  const [messageBanner, setMessageBanner] = useState<{
    sig: string;
    count: number;
    threadId: string;
    senderLabel: string;
    preview: string;
  } | null>(null);
  const seenUnreadSigRef = useRef<string>("");
  const dismissedSigRef = useRef<string>("");
  const initialPollDoneRef = useRef(false);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeTabRef = useRef<TabId>("main");

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  // ---- 뒤로 가기 계층: 홈(시작점) → 탭 → 채팅방·모달 ----
  // 홈은 히스토리의 시작점이다. 홈에서 다른 탭으로 갈 때만 한 칸을 쌓고, 탭끼리
  // 옮겨 다닐 때는 그 칸을 replaceState로 갈아 끼운다. 그래서 어느 비-홈 탭의
  // 최상위에서든 뒤로 가기 1번이면 홈으로 돌아오고, 홈에서 한 번 더 누르면 앱이
  // 종료된다. 그 위로 채팅방·모달은 각각 한 칸을 더 써서 뒤로 가기가 먼저 그
  // 화면을 닫는다 (채팅방 → 목록 → 홈 → 종료).
  const tabEntryRef = useRef(false);
  const detailEntryRef = useRef(false);
  const modalEntryRef = useRef(false);
  const operatorEntryRef = useRef(false);
  const swimEntryRef = useRef(false);
  // 다른 탭에서 종 안내를 눌러 홈으로 건너오는 중이면, 홈에 착지한 뒤 팝업을 연다
  const pendingOperatorOpenRef = useRef(false);
  // 채팅방 칸을 걷어내면서 탭을 바꾸는 중이면, 착지한 칸을 새 탭으로 바꾼다
  const pendingTabReplaceRef = useRef<TabId | null>(null);
  // 상세 화면을 UI 버튼으로 닫아 그 칸을 걷어내는 중이면, 착지한 칸을 탭 칸으로 남긴다
  const pendingDetailCollapseRef = useRef(false);
  // 쪽지 탭이 맡겨 둔 "상세 화면 닫기" 함수 (뒤로 가기 때 부른다)
  const closeDetailRef = useRef<(() => void) | null>(null);
  const registerDetailClose = useCallback((close: (() => void) | null) => {
    closeDetailRef.current = close;
  }, []);

  // Next.js 라우터가 히스토리 state에 자기 표식(__NA·트리)을 넣어 두는데, 우리가 그걸
  // 지우고 state를 새로 쓰면 뒤로 가기 때 라우터가 모르는 칸이라 판단해 페이지를
  // 통째로 다시 불러온다. 그래서 기존 state를 그대로 두고 splash 정보만 얹는다.
  const splashState = useCallback(
    (extra: Record<string, unknown>) => {
      const prev = window.history.state;
      const base = prev && typeof prev === "object" ? prev : {};
      return { ...base, ...extra };
    },
    []
  );

  // 운영 현황 팝업 열기·닫기 — 프로필 모달과 같은 방식으로 히스토리 한 칸을 쓴다
  const openOperatorModal = useCallback(() => {
    if (!operatorEntryRef.current) {
      window.history.pushState(
        splashState({ splashTab: activeTabRef.current, splashOperator: true }),
        ""
      );
      operatorEntryRef.current = true;
    }
    setOperatorModalOpen(true);
  }, [splashState]);

  const closeOperatorModal = useCallback(() => {
    if (operatorEntryRef.current) {
      // 모달 칸을 지금 탭 칸으로 접는다 (뒤로 가기 한 번은 홈으로 이어지게)
      operatorEntryRef.current = false;
      window.history.replaceState(
        splashState({ splashTab: activeTabRef.current }),
        ""
      );
    }
    setOperatorModalOpen(false);
  }, [splashState]);

  // 주말 수영 투표 팝업 열기·닫기 — 역시 히스토리 한 칸을 써서 뒤로 가기로 닫히게 한다
  const openSwimModal = useCallback(() => {
    if (!swimEntryRef.current) {
      window.history.pushState(
        splashState({ splashTab: activeTabRef.current, splashSwim: true }),
        ""
      );
      swimEntryRef.current = true;
    }
    setSwimModalOpen(true);
  }, [splashState]);

  const closeSwimModal = useCallback(() => {
    if (swimEntryRef.current) {
      swimEntryRef.current = false;
      window.history.replaceState(
        splashState({ splashTab: activeTabRef.current }),
        ""
      );
    }
    setSwimModalOpen(false);
  }, [splashState]);

  const applyTabFromHistory = useCallback((tab: TabId) => {
    activeTabRef.current = tab;
    setActiveTab(tab);
    setProfileModalOpen(false);
    scrollAppToTop();
    if (tab === "main" && pendingOperatorOpenRef.current) {
      pendingOperatorOpenRef.current = false;
      openOperatorModal();
    }
  }, [openOperatorModal]);

  const navigateTab = useCallback((tab: TabId) => {
    if (activeTabRef.current === tab) return;
    const from = activeTabRef.current;
    activeTabRef.current = tab;
    setActiveTab(tab);
    // 스크롤은 루트가 아니라 #app-scroll이 담당하므로 래퍼를 직접 올린다
    scrollAppToTop();

    if (tab === "main") {
      // 홈으로 돌아갈 때는 위에 쌓아 둔 칸(채팅방·탭)을 모두 걷어낸다
      const depth =
        (detailEntryRef.current ? 1 : 0) + (tabEntryRef.current ? 1 : 0);
      detailEntryRef.current = false;
      tabEntryRef.current = false;
      if (depth > 0) window.history.go(-depth);
      return;
    }

    if (from === "main" && !tabEntryRef.current) {
      // 홈 → 비-홈 탭: 딱 한 칸만 쌓는다
      window.history.pushState(splashState({ splashTab: tab }), "");
      tabEntryRef.current = true;
      return;
    }

    if (detailEntryRef.current) {
      // 채팅방 칸을 걷어낸 뒤 착지한 탭 칸을 새 탭으로 바꾼다 (히스토리 길이 유지)
      detailEntryRef.current = false;
      pendingTabReplaceRef.current = tab;
      window.history.back();
      return;
    }

    // 이미 비-홈 탭 칸이 있으니 새로 쌓지 않고 그 칸만 갈아 끼운다
    window.history.replaceState(splashState({ splashTab: tab }), "");
    tabEntryRef.current = true;
  }, [splashState]);

  // ---- 더보기(버킷리스트 · 익명 건의함 · 미니게임) 가로 스와이프 ----
  // 왼쪽으로 밀면 다음 탭, 오른쪽으로 밀면 이전 탭. 탭 이동은 전부 navigateTab을
  // 거치므로 히스토리 계층(뒤로 가기 1번 = 홈)과 스크롤 상단 이동이 그대로 유지된다.
  const moreTabIndex = MORE_TABS.indexOf(activeTab as MoreTabId);
  const prevMoreTabIndexRef = useRef(-1);
  const [moreSlideDir, setMoreSlideDir] = useState(1);

  useEffect(() => {
    if (moreTabIndex < 0) return;
    const prev = prevMoreTabIndexRef.current;
    if (prev >= 0 && prev !== moreTabIndex) {
      setMoreSlideDir(moreTabIndex > prev ? 1 : -1);
    }
    prevMoreTabIndexRef.current = moreTabIndex;
  }, [moreTabIndex]);

  const moreSwipe = useHorizontalSwipe({
    enabled: moreTabIndex >= 0,
    onSwipeLeft: () => {
      if (moreTabIndex >= 0 && moreTabIndex < MORE_TABS.length - 1) {
        navigateTab(MORE_TABS[moreTabIndex + 1]);
      }
    },
    onSwipeRight: () => {
      if (moreTabIndex > 0) {
        navigateTab(MORE_TABS[moreTabIndex - 1]);
      }
    },
  });

  // 채팅방을 열면 히스토리에 한 칸을 더 쌓고, 닫으면 그 칸을 탭 칸으로 접는다
  const handleDetailOpenChange = useCallback((open: boolean) => {
    if (open) {
      if (!detailEntryRef.current) {
        window.history.pushState(
          splashState({ splashTab: activeTabRef.current, splashDetail: true }),
          ""
        );
        detailEntryRef.current = true;
      }
      return;
    }
    if (detailEntryRef.current) {
      detailEntryRef.current = false;
      // 상세 칸을 그대로 두면 뒤로 가기가 한 번 더 목록에 머문다. 칸을 실제로
      // 걷어내(history.back) 목록에서 뒤로 가기 한 번이면 홈으로 이어지게 한다.
      pendingDetailCollapseRef.current = true;
      window.history.back();
    }
  }, [splashState]);

  const openProfileModal = useCallback(() => {
    window.history.pushState(
      splashState({ splashTab: activeTabRef.current, splashProfile: true }),
      ""
    );
    modalEntryRef.current = true;
    setProfileModalOpen(true);
  }, [splashState]);

  const closeProfileModal = useCallback(() => {
    if (modalEntryRef.current) {
      // 모달 칸을 지금 탭 칸으로 접는다 (뒤로 가기 한 번은 홈으로 이어지게)
      modalEntryRef.current = false;
      window.history.replaceState(splashState({ splashTab: activeTabRef.current }), "");
    }
    setProfileModalOpen(false);
  }, [splashState]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (pendingTabReplaceRef.current) {
        const tab = pendingTabReplaceRef.current;
        pendingTabReplaceRef.current = null;
        tabEntryRef.current = true;
        window.history.replaceState(splashState({ splashTab: tab }), "");
        return;
      }
      // 상세 화면을 UI로 닫으며 그 칸을 걷어낸 경우 — 착지한 칸은 탭 칸 그대로
      if (pendingDetailCollapseRef.current) {
        pendingDetailCollapseRef.current = false;
        tabEntryRef.current = true;
        window.history.replaceState(
          splashState({ splashTab: activeTabRef.current }),
          ""
        );
        return;
      }
      // 모달이 열려 있으면 뒤로 가기는 모달만 닫는다
      if (modalEntryRef.current) {
        modalEntryRef.current = false;
        setProfileModalOpen(false);
        return;
      }
      // 운영 현황 팝업이 열려 있으면 뒤로 가기는 팝업만 닫는다
      if (operatorEntryRef.current) {
        operatorEntryRef.current = false;
        setOperatorModalOpen(false);
        return;
      }
      // 주말 수영 투표 팝업이 열려 있으면 뒤로 가기는 팝업만 닫는다
      if (swimEntryRef.current) {
        swimEntryRef.current = false;
        setSwimModalOpen(false);
        return;
      }
      // 채팅방 안이면 뒤로 가기는 목록으로 나온다
      if (detailEntryRef.current) {
        detailEntryRef.current = false;
        closeDetailRef.current?.();
        return;
      }
      tabEntryRef.current = false;
      const state = event.state as { splashTab?: TabId } | null;
      applyTabFromHistory(state?.splashTab ?? "main");
    };
    window.addEventListener("popstate", onPopState);
    // 지금 화면을 히스토리의 시작점(홈)으로 등록해 두어 첫 뒤로 가기가 홈에서 끝나게
    window.history.replaceState(splashState({ splashTab: activeTabRef.current }), "");
    return () => window.removeEventListener("popstate", onPopState);
  }, [applyTabFromHistory, splashState]);

  // Profile Edit / PIN Change modal state
  const [modalView, setModalView] = useState<"profile" | "pin">("profile");
  const [editNickname, setEditNickname] = useState("");
  const [mbti, setMbti] = useState("");
  const [age, setAge] = useState("");
  const [favoritePool, setFavoritePool] = useState("");
  const [obsession, setObsession] = useState("");
  const [goal2027, setGoal2027] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmNewPin, setConfirmNewPin] = useState("");
  const [modalMessage, setModalMessage] = useState("");
  const [modalSaving, setModalSaving] = useState(false);
  // 테스트 모드 복귀 상태 (테스트 계정으로 볼 때만 쓰인다)
  const [testExitLoading, setTestExitLoading] = useState(false);
  const [testExitError, setTestExitError] = useState("");

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!data.user) {
          router.replace(withInstallQuery("/"));
          return;
        }
        if (!data.user.profile_completed) {
          router.replace(withInstallQuery("/onboarding"));
          return;
        }
        setUser(data.user);
        setEditNickname(data.user.nickname || "");
        setMbti(data.user.mbti || "");
        setAge(data.user.age || "");
        setFavoritePool(data.user.favorite_pool || "");
        setObsession(data.user.current_obsession || "");
        setGoal2027(data.user.goal_2027 || "");
      })
      .catch(() => router.replace(withInstallQuery("/")));
  }, [router]);

  const closeMessageBanner = useCallback(() => {
    setMessageBanner((prev) => {
      if (prev) dismissedSigRef.current = prev.sig;
      return null;
    });
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
  }, []);

  const checkUnreadMessages = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch("/api/threads", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const threads: PublicThreadSummary[] = data.threads || [];

      let readMap: Record<string, number> = {};
      try {
        readMap = JSON.parse(
          localStorage.getItem(`splash_read_threads_${user.id}`) || "{}"
        );
      } catch {
        readMap = {};
      }

      const unread = threads.filter(
        (t) =>
          !t.last_message_is_mine &&
          new Date(t.last_message_at).getTime() > (readMap[t.id] || 0)
      );
      const count = unread.length;
      setUnreadCount(count);

      // A signature of the currently unread last messages, so the same note
      // never pops the banner twice (poll to poll, or after being dismissed).
      const ids = unread.map((t) => t.last_message_id || t.id);
      const sig = [...ids].sort().join("|");
      const isFirstPoll = !initialPollDoneRef.current;
      initialPollDoneRef.current = true;

      const previousIds = new Set(
        seenUnreadSigRef.current ? seenUnreadSigRef.current.split("|") : []
      );
      const hasFreshNote = unread.some((t) =>
        isFirstPoll ? true : !previousIds.has(t.last_message_id || t.id)
      );
      seenUnreadSigRef.current = sig;

      const onMessagesTab = activeTabRef.current === "messages";
      if (hasFreshNote && !onMessagesTab && sig !== dismissedSigRef.current) {
        const newest = [...unread].sort(
          (a, b) =>
            new Date(b.last_message_at).getTime() -
            new Date(a.last_message_at).getTime()
        )[0];

        setMessageBanner({
          sig,
          count,
          threadId: newest.id,
          senderLabel: newest.display_name,
          preview: newest.last_message,
        });

        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate([60, 40, 90]);
          } catch {
            // ignore
          }
        }
        if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = setTimeout(() => {
          setMessageBanner((prev) => {
            if (prev) dismissedSigRef.current = prev.sig;
            return null;
          });
          bannerTimerRef.current = null;
        }, 6000);
      }
    } catch {
      // ignore transient network error
    }
  }, [user]);

  // ---- 게시판 새 글 · 내 글 댓글 · 공지 알림 ----
  const closeAlertBanner = useCallback(() => {
    setAlertBanner(null);
    if (alertBannerTimerRef.current) {
      clearTimeout(alertBannerTimerRef.current);
      alertBannerTimerRef.current = null;
    }
  }, []);

  const showAlertBanner = useCallback((banner: AlertBanner) => {
    setAlertBanner(banner);
    if (alertBannerTimerRef.current) clearTimeout(alertBannerTimerRef.current);
    alertBannerTimerRef.current = setTimeout(() => {
      setAlertBanner(null);
      alertBannerTimerRef.current = null;
    }, 7000);
  }, []);

  const markBoardSeen = useCallback(() => {
    if (!user) return;
    writeSeenNow(`splash_board_last_seen_at_${user.id}`);
    setBoardUnreadCount(0);
  }, [user]);

  const markCommentsSeen = useCallback(() => {
    if (!user) return;
    writeSeenNow(`splash_comments_last_seen_at_${user.id}`);
    setCommentUnreadCount(0);
    setCommentAlerts((prev) => prev.map((a) => ({ ...a, isNew: false })));
  }, [user]);

  const markNoticesSeen = useCallback(() => {
    if (!user) return;
    writeSeenNow(`splash_notices_last_seen_at_${user.id}`);
    setNoticeUnreadCount(0);
    setNoticeItems((prev) => prev.map((n) => ({ ...n, isNew: false })));
  }, [user]);

  // 관리자 종의 오류 신고도 종을 열면 확인한 것으로 친다
  const markBugsSeen = useCallback(() => {
    if (!user?.is_admin) return;
    writeSeenNow(`splash_bugs_last_seen_at_${user.id}`);
    setBugUnreadCount(0);
    setBugAlerts((prev) => prev.map((b) => ({ ...b, isNew: false })));
  }, [user]);

  // 원지영 님 전용 — `운영 현황` 기능 안내를 읽으면 다시 안 뜨도록 기록한다
  const markOperatorGuideSeen = useCallback(() => {
    if (!user || user.name !== "원지영") return;
    if (hasReadOperatorGuide(user.id)) return;
    try {
      localStorage.setItem(operatorGuideSeenKey(user.id), "1");
    } catch {
      // 저장할 수 없으면 이번에 연 종에서만 보여 주고 다음에 다시 안내한다
    }
    // 저장소 기록이 바뀌면 seen 파생값이 true가 되므로 이 렌더에서 바로 배지가 내려간다
    setOperatorGuideJustRead(true);
  }, [user]);

  /**
   * 게시판 글·내 글 댓글·공지를 한 번에 확인한다. 처음 들어온 사람은 지금을
   * 기준으로 시작해 예전 글이 한꺼번에 새 글로 뜨지 않게 하고, 게시판을 보고
   * 있는 동안에는 새 글·댓글을 계속 확인한 것으로 친다.
   */
  const checkBoardActivity = useCallback(async () => {
    if (!user) return;
    const boardKey = `splash_board_last_seen_at_${user.id}`;
    const commentsKey = `splash_comments_last_seen_at_${user.id}`;
    const noticesKey = `splash_notices_last_seen_at_${user.id}`;

    // 기준 시각이 없는 사람은 지금부터 센다
    let boardSeen = readSeenAt(boardKey);
    if (boardSeen === null) boardSeen = writeSeenNow(boardKey);
    let commentsSeen = readSeenAt(commentsKey);
    if (commentsSeen === null) commentsSeen = writeSeenNow(commentsKey);
    let noticesSeen = readSeenAt(noticesKey);
    if (noticesSeen === null) noticesSeen = writeSeenNow(noticesKey);

    if (isBoardTab(activeTabRef.current)) {
      boardSeen = writeSeenNow(boardKey);
      commentsSeen = writeSeenNow(commentsKey);
      setBoardUnreadCount(0);
      setCommentUnreadCount(0);
    }

    let posts: PublicPost[] = [];
    let postsOk = false;
    try {
      const res = await fetch("/api/posts", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        posts = data.posts || [];
        postsOk = true;
      }
    } catch {
      // ignore transient network error
    }

    let notices: AdminNotice[] = [];
    let noticesOk = false;
    try {
      const res = await fetch("/api/notices", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        notices = data.notices || [];
        noticesOk = true;
      }
    } catch {
      // ignore transient network error
    }

    // 조회가 실패했으면 배지를 지우지 않고 지난 값을 그대로 둔다
    if (!postsOk && !noticesOk) return;

    // 조회하는 사이 게시판으로 넘어왔으면 새 글·댓글은 확인한 것으로 친다
    if (isBoardTab(activeTabRef.current)) {
      boardSeen = writeSeenNow(boardKey);
      commentsSeen = writeSeenNow(commentsKey);
    }
    const onBoard = isBoardTab(activeTabRef.current);

    if (postsOk) {
      // 1) 다른 사람의 새 글 수 (하단 게시판 아이콘 배지)
      const freshPosts = posts.filter(
        (p) => !p.is_mine && Date.parse(p.created_at) > boardSeen
      );
      setBoardUnreadCount(onBoard ? 0 : freshPosts.length);

      // 2) 내 글에 달린 다른 사람의 댓글 (최근 것부터 최대 8개)
      const alerts = collectCommentAlerts(posts, commentsSeen, onBoard);
      setCommentAlerts(alerts);
      setCommentUnreadCount(
        onBoard ? 0 : alerts.filter((a) => a.isNew).length
      );

      const commentIds = new Set(alerts.map((a) => a.id));
      const prevCommentIds = seenCommentIdsRef.current;
      seenCommentIdsRef.current = commentIds;
      const freshComments = prevCommentIds
        ? alerts.filter((a) => a.isNew && !prevCommentIds.has(a.id))
        : [];

      // 4) 새로 달린 댓글만 상단 배너로 알린다 (첫 조회는 기준만 잡는다)
      if (freshComments.length > 0 && !onBoard) {
        const newest = [...freshComments].sort(
          (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
        )[0];
        showAlertBanner({
          kind: "comment",
          sig: freshComments.map((a) => a.id).join("|"),
          count: freshComments.length,
          author: newest.authorNickname,
          title: commentBannerTitle(newest.reason),
          postId: newest.postId,
          commentId: newest.commentId,
        });
      }
    }

    if (noticesOk) {
      // 3) 운영진 공지 (최신 6개를 보여 주고, 배지는 전체 미확인 수)
      const noticeList: NoticeItem[] = notices.map((n) => ({
        id: n.id,
        title: n.title,
        content: n.content,
        createdAt: n.created_at,
        isNew: Date.parse(n.created_at) > noticesSeen,
      }));
      setNoticeItems(noticeList.slice(0, 6));
      setNoticeUnreadCount(noticeList.filter((n) => n.isNew).length);

      const noticeIds = new Set(noticeList.map((n) => n.id));
      const prevNoticeIds = seenNoticeIdsRef.current;
      seenNoticeIdsRef.current = noticeIds;
      const freshNotices = prevNoticeIds
        ? noticeList.filter((n) => n.isNew && !prevNoticeIds.has(n.id))
        : [];

      // 새 공지는 배너에서도 알린다 (공지를 댓글보다 먼저 보여 준다)
      if (freshNotices.length > 0) {
        showAlertBanner({
          kind: "notice",
          sig: freshNotices.map((n) => n.id).join("|"),
          title: freshNotices[0].title || excerpt(freshNotices[0].content, 40),
          content: excerpt(freshNotices[0].content, 60),
        });
      }
    }
  }, [user, showAlertBanner]);

  // ---- 관리자 종(🔔)의 앱 오류 신고 — 관리자에게만 조회한다 ----
  const checkBugReports = useCallback(async () => {
    if (!user?.is_admin) return;
    const key = `splash_bugs_last_seen_at_${user.id}`;
    let seen = readSeenAt(key);
    if (seen === null) seen = writeSeenNow(key);

    try {
      const res = await fetch("/api/bug-reports", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      const list: BugReport[] = Array.isArray(data.reports) ? data.reports : [];
      const openList = list.filter((r) => r.status === "open");

      const items: BugAlertItem[] = openList.slice(0, 6).map((r) => ({
        id: r.id,
        screen: r.screen,
        content: r.content,
        reporterNickname: r.reporter_nickname || r.reporter_name || "모임원",
        createdAt: r.created_at,
        isNew: Date.parse(r.created_at) > seen!,
      }));
      setBugAlerts(items);
      setBugOpenTotal(openList.length);
      setBugUnreadCount(items.filter((b) => b.isNew).length);

      // 새로 들어온 신고만 상단 베너로 알린다 (첫 조회는 기준만 잡는다)
      const ids = new Set(items.map((b) => b.id));
      const prevIds = seenBugIdsRef.current;
      seenBugIdsRef.current = ids;
      if (prevIds) {
        const fresh = items.filter((b) => !prevIds.has(b.id));
        if (fresh.length > 0) {
          showAlertBanner({
            kind: "bug",
            sig: fresh.map((b) => b.id).join("|"),
            count: fresh.length,
            screen: fresh[0].screen,
            preview: excerpt(fresh[0].content, 52),
          });
        }
      }
    } catch {
      // 잠시 네트워크가 끊겨도 지난 알림을 지우지 않는다
    }
  }, [user, showAlertBanner]);

  // 게시판 탭을 열면 그 순간까지의 글·댓글을 본 것으로 기록한다
  useEffect(() => {
    if (!user || activeTab !== "board") return;
    markBoardSeen();
    markCommentsSeen();
  }, [user, activeTab, markBoardSeen, markCommentsSeen]);

  // 종 드롭다운은 바깥을 누르면 닫힌다
  useEffect(() => {
    if (!bellOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (bellWrapRef.current && target && bellWrapRef.current.contains(target)) {
        return;
      }
      setBellOpen(false);
      setOperatorGuideJustRead(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [bellOpen]);

  // Poll while the screen is visible, and check again the moment the person
  // comes back to the app (focus / visibilitychange) so a note that arrived
  // while they were away still pops the banner right away.
  useEffect(() => {
    if (!user) return;
    let interval: ReturnType<typeof setInterval> | null = null;

    const stop = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };
    const poll = () => {
      checkUnreadMessages();
      checkBoardActivity();
      checkBugReports();
    };
    const start = () => {
      if (interval) return;
      poll();
      interval = setInterval(poll, 8000);
    };
    const handleVisibility = () => {
      if (document.visibilityState === "visible") start();
      else stop();
    };

    start();
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", poll);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", poll);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      if (alertBannerTimerRef.current) clearTimeout(alertBannerTimerRef.current);
    };
  }, [user, checkUnreadMessages, checkBoardActivity, checkBugReports]);

  const openMessagesFromBanner = useCallback(() => {
    if (messageBanner) {
      dismissedSigRef.current = messageBanner.sig;
      setJumpThreadId(messageBanner.threadId);
    }
    setMessageBanner(null);
    if (bannerTimerRef.current) {
      clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    navigateTab("messages");
  }, [messageBanner]);

  // 종(🔔)을 열면 그 순간까지의 공지·댓글·안내를 확인한 것으로 치고, 종은 목록을 보여 준다
  const toggleBell = useCallback(() => {
    if (!bellOpen) {
      markNoticesSeen();
      markCommentsSeen();
      markBugsSeen();
      setOperatorGuideJustRead(false);
      markOperatorGuideSeen();
      closeAlertBanner();
    } else {
      setOperatorGuideJustRead(false);
    }
    setBellOpen(!bellOpen);
  }, [bellOpen, markNoticesSeen, markCommentsSeen, markBugsSeen, markOperatorGuideSeen, closeAlertBanner]);

  // 관리자만 — 종의 앱 오류 신고를 누르면 관리자 화면 운영 탭으로 간다
  const openBugReportsFromBell = useCallback(() => {
    markBugsSeen();
    setBellOpen(false);
    router.push("/admin?tab=control");
  }, [markBugsSeen, router]);

  // 홈의 `앱 오류 신고` 카드 — 뒤로 가기로도 닫히는 화면 칸을 하나 쓴다
  const handleOpenBugReport = useCallback(() => {
    registerDetailClose(() => setBugReportOpen(false));
    handleDetailOpenChange(true);
    setBugReportOpen(true);
  }, [handleDetailOpenChange, registerDetailClose]);

  const handleCloseBugReport = useCallback(() => {
    setBugReportOpen(false);
    registerDetailClose(null);
    handleDetailOpenChange(false);
  }, [handleDetailOpenChange, registerDetailClose]);

  const openBoardFromBell = useCallback(
    (alert?: CommentAlert | null) => {
      markBoardSeen();
      markCommentsSeen();
      setBellOpen(false);
      // 알림을 누른 그 글·댓글로 바로 이동한다 (위치 스크롤은 게시판 탭이 맡는다)
      setBoardJump(
        alert
          ? {
              postId: alert.postId,
              commentId: alert.commentId,
              nonce: Date.now(),
            }
          : null
      );
      navigateTab("board");
    },
    [markBoardSeen, markCommentsSeen, navigateTab]
  );

  // 종의 `운영 현황` 안내를 누르면 홈으로 가서 팝업을 바로 연다 (다른 탭에 있었어도)
  const openOperatorGuideFromBell = useCallback(() => {
    markOperatorGuideSeen();
    setOperatorGuideJustRead(false);
    setBellOpen(false);
    if (activeTabRef.current === "main") {
      openOperatorModal();
      return;
    }
    pendingOperatorOpenRef.current = true;
    navigateTab("main");
  }, [markOperatorGuideSeen, navigateTab, openOperatorModal]);

  const handleAlertBannerClick = useCallback(() => {
    if (!alertBanner) return;
    if (alertBanner.kind === "bug") {
      markBugsSeen();
      closeAlertBanner();
      router.push("/admin?tab=control");
      return;
    }
    if (alertBanner.kind === "notice") {
      markNoticesSeen();
      markCommentsSeen();
      closeAlertBanner();
      setOperatorGuideJustRead(false);
      setBellOpen(true);
      return;
    }
    markCommentsSeen();
    markBoardSeen();
    closeAlertBanner();
    setBoardJump({
      postId: alertBanner.postId,
      commentId: alertBanner.commentId,
      nonce: Date.now(),
    });
    navigateTab("board");
  }, [alertBanner, markNoticesSeen, markCommentsSeen, markBoardSeen, markBugsSeen, closeAlertBanner, navigateTab, router]);

  const handleStartAnonymousChat = (targetName: string) => {
    setChatTarget(targetName);
    navigateTab("messages");
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/");
  };

  const handleExitTestMode = async () => {
    setTestExitLoading(true);
    setTestExitError("");
    try {
      const res = await fetch("/api/auth/test-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "exit" }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setTestExitError(data?.error || "내 계정으로 돌아가지 못했어요.");
        setTestExitLoading(false);
        return;
      }
      window.location.replace("/home");
    } catch {
      setTestExitError("내 계정으로 돌아가지 못했어요. 잠시 후 다시 시도해 주세요.");
      setTestExitLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalSaving(true);
    setModalMessage("");
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nickname: user && !user.nickname_locked ? editNickname.trim() : undefined,
          mbti: mbti.trim().toUpperCase(),
          age: age.trim(),
          favorite_pool: favoritePool.trim(),
          current_obsession: obsession.trim(),
          goal_2027: goal2027.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalMessage(data.error || "저장 실패");
      } else {
        setUser(data.user);
        setModalMessage("프로필 카드가 업데이트되었어요! 🫧");
      }
    } finally {
      setModalSaving(false);
    }
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalSaving(true);
    setModalMessage("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPin, newPin, confirmNewPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalMessage(data.error || "변경 실패");
      } else {
        setCurrentPin("");
        setNewPin("");
        setConfirmNewPin("");
        setModalMessage("비밀번호가 변경되었습니다!");
      }
    } finally {
      setModalSaving(false);
    }
  };

  if (!user) {
    return (
      <div className="relative min-h-[100dvh] bg-[#0B0B0E] noise-overlay overflow-hidden flex flex-col items-center justify-center gap-7">
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[62%] w-72 h-72 rounded-full animate-pulse-glow"
          style={{
            background:
              "radial-gradient(circle, rgba(30,200,255,0.3) 0%, rgba(43,140,255,0.14) 45%, transparent 72%)",
            filter: "blur(40px)",
          }}
        />

        <div className="relative">
          <div aria-hidden className="absolute inset-0 -m-6 rounded-full bg-[#1EC8FF]/25 blur-2xl animate-pulse-glow" />
          <img
            src="/splash-character.png"
            alt=""
            width={96}
            height={103}
            className="select-none pointer-events-none relative w-24 h-24 object-contain animate-float-soft drop-shadow-[0_14px_30px_rgba(30,200,255,0.32)]"
          />
        </div>

        <div className="relative flex flex-col items-center gap-3">
          <span className="font-poster text-xl font-extrabold tracking-tight bg-gradient-to-r from-[#2B8CFF] via-[#1EC8FF] to-[#8AF0FF] bg-clip-text text-transparent">
            SPLASH
          </span>
          <div className="h-[3px] w-24 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#1EC8FF] to-[#8AF0FF] animate-loading-sweep" />
          </div>
        </div>
      </div>
    );
  }

  const isTestMode = user.name === TEST_MEMBER_NAME;
  // 원지영 님에게만 — `운영 현황` 기능 안내 1회성 종 알림
  const isOperatorGuideTarget = user.name === "원지영";
  const operatorGuideRead = !isOperatorGuideTarget || hasReadOperatorGuide(user.id);
  const operatorGuideUnread = isOperatorGuideTarget && !operatorGuideRead;
  // 종을 연 동안에만 보이고, 이미 읽은 안내는 다시 열면 사라진다
  const operatorGuideVisible =
    isOperatorGuideTarget && bellOpen && (!operatorGuideRead || operatorGuideJustRead);
  const operatorGuideIsNew = operatorGuideUnread || operatorGuideJustRead;
  const bellUnreadTotal =
    noticeUnreadCount +
    commentUnreadCount +
    bugUnreadCount +
    (operatorGuideUnread ? 1 : 0);
  // 종 목록에서 기존 `내 글 댓글`과 `내 댓글`(내 댓글에 대댓글·내 댓글 아래 새 댓글) 알림을 나눠 보여 준다
  const postCommentAlerts = commentAlerts.filter((a) => a.reason === "post_comment");
  const myCommentAlerts = commentAlerts.filter((a) => a.reason !== "post_comment");

  // 상단 새 소식 베너의 문구·색 — 공지 / 내 글 댓글 / (관리자) 오류 신고
  const alertBannerMeta = alertBanner
    ? alertBanner.kind === "notice"
      ? {
          emoji: "📢",
          aria: `새 공지: ${alertBanner.title}. 눌러서 확인하기`,
          title: `📢 새 공지: ${alertBanner.title}`,
          sub: alertBanner.content,
          border: "border-[#FFD600]/50",
          gradient: "from-[#FFD600]/16 to-[#FF2E93]/10",
          iconBg: "bg-gradient-to-br from-[#FFD600] to-[#FF9E2C] shadow-[0_0_18px_rgba(255,214,0,0.45)] text-black",
          bar: "from-[#1EC8FF] to-[#FF2E93]",
        }
      : alertBanner.kind === "comment"
      ? {
          emoji: "💬",
          aria: `${alertBanner.title.replace(/^💬\s*/, "")} ${alertBanner.count}개. 눌러서 확인하기`,
          title: alertBanner.title,
          sub: `${alertBanner.author} · 눌러서 확인하기`,
          border: "border-[#1EC8FF]/50",
          gradient: "from-[#1EC8FF]/16 to-[#FF2E93]/10",
          iconBg: "bg-gradient-to-br from-[#1EC8FF] to-[#2B8CFF] shadow-[0_0_18px_rgba(30,200,255,0.45)] text-black",
          bar: "from-[#1EC8FF] to-[#FF2E93]",
        }
      : {
          emoji: "🐞",
          aria: `새 앱 오류 신고 ${alertBanner.count}건. 관리자 화면에서 확인하기`,
          title: `🐞 새 앱 오류 신고 ${alertBanner.count}건`,
          sub: `${alertBanner.screen} · ${alertBanner.preview}`,
          border: "border-[#FF6B4A]/55",
          gradient: "from-[#FF6B4A]/18 to-[#FF2E93]/10",
          iconBg: "bg-gradient-to-br from-[#FF6B4A] to-[#FF9B80] shadow-[0_0_18px_rgba(255,107,74,0.45)] text-black",
          bar: "from-[#FF6B4A] to-[#FF2E93]",
        }
    : null;

  const navItems: {
    id: TabId;
    label: string;
    icon: React.ReactNode;
    isActive?: boolean;
  }[] = [
    { id: "main", label: "홈", icon: <Home className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    { id: "members", label: "멤버카드", icon: <Layers className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    { id: "awards", label: "어워즈", icon: <Trophy className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    { id: "rolling", label: "롤링페이퍼", icon: <StickyNote className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    { id: "board", label: "게시판", icon: <MessageSquare className="w-4 h-4 sm:w-[18px] sm:h-[18px]" /> },
    {
      id: "bucket",
      label: "더보기",
      icon: <LayoutGrid className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />,
      isActive:
        activeTab === "bucket" ||
        activeTab === "suggestions" ||
        activeTab === "games",
    },
  ];

  return (
    <div className="app-shell bg-[#0B0B0E] noise-overlay text-white">
      {/* Subtle Ambient Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/4 w-96 h-96 rounded-full bg-[#1EC8FF]/10 blur-[130px]" />
        <div className="absolute top-1/2 -right-32 w-96 h-96 rounded-full bg-[#FF2E93]/10 blur-[130px]" />
      </div>

      {/* ================= TOP STICKY HEADER ================= */}
      <header className="pt-safe sticky top-0 z-30 bg-[#0B0B0E]/85 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 h-13 sm:h-16 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigateTab("main")}
            className="flex items-center gap-2 shrink-0 text-left group active:scale-95 transition-transform"
            aria-label="메인 화면으로 이동"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl sm:rounded-2xl overflow-hidden ring-1 ring-white/15 shadow-[0_0_18px_rgba(30,200,255,0.35)] shrink-0 group-hover:brightness-110 transition-all">
              <img
                src="/splash-character.png"
                alt=""
                width={36}
                height={36}
                className="select-none pointer-events-none w-full h-full object-cover"
              />
            </div>
            <div className="whitespace-nowrap">
              <h1 className="font-poster text-sm sm:text-base font-extrabold tracking-tight leading-none whitespace-nowrap group-hover:text-[#1EC8FF] transition-colors">
                SPLASH
              </h1>
              <p className="text-[10px] font-semibold text-zinc-400 mt-0.5 whitespace-nowrap">
                수영모임 송년회
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
            {/* Messages Button (moved up from bottom dock) */}
            <button
              type="button"
              onClick={() => navigateTab("messages")}
              aria-label={
                unreadCount > 0 ? `익명쪽지 · 읽지 않은 쪽지 ${unreadCount}개` : "익명쪽지"
              }
              title="익명쪽지"
              className={`relative h-8 sm:h-9 pl-2 pr-2.5 sm:pl-2.5 sm:pr-3 rounded-full flex items-center gap-1 sm:gap-1.5 border transition-all shrink-0 active:scale-95 ${
                activeTab === "messages"
                  ? "bg-[#1EC8FF] border-[#1EC8FF] text-black shadow-[0_0_14px_rgba(30,200,255,0.45)]"
                  : "bg-white/[0.07] hover:bg-white/[0.14] border-white/12 text-zinc-200 hover:text-white"
              }`}
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span className="text-[10px] sm:text-xs font-black tracking-tight whitespace-nowrap">
                익명쪽지
              </span>
              {unreadCount > 0 && (
                <span className="min-w-[17px] h-[17px] px-1 rounded-full bg-[#FF2E93] text-white text-[9px] font-black flex items-center justify-center shrink-0 shadow-[0_0_10px_rgba(255,46,147,0.8)]">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>

            {/* Admin Button — ONLY visible to 김민재 */}
            {user.is_admin && (
              <Link
                href="/admin"
                aria-label="관리자 페이지"
                title="관리자 페이지"
                className="w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-full bg-[#FFD600]/15 hover:bg-[#FFD600]/25 border border-[#FFD600]/40 text-[#FFD600] text-[11px] sm:text-xs font-extrabold flex items-center justify-center gap-1 transition-all whitespace-nowrap shrink-0"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">관리자</span>
              </Link>
            )}

            {/* User Pill (opens My Profile / PIN / Logout) */}
            <button
              type="button"
              onClick={() => {
                setModalMessage("");
                setModalView("profile");
                openProfileModal();
              }}
              className="pl-1.5 pr-2 sm:pl-2.5 sm:pr-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] border border-white/12 flex items-center gap-1 sm:gap-2 transition-all min-w-0 max-w-[104px] sm:max-w-none"
            >
              <span className="text-sm sm:text-base leading-none shrink-0">{user.nickname_emoji}</span>
              <div className="text-left min-w-0">
                <div className="text-[11px] sm:text-xs font-extrabold text-white leading-none whitespace-nowrap truncate">
                  {user.name}
                </div>
                <div className="text-[10px] text-[#1EC8FF] font-semibold leading-none mt-0.5 whitespace-nowrap truncate">
                  {user.nickname}
                </div>
              </div>
            </button>

            {/* Bell — 운영진 공지 · 내 글에 달린 댓글 알림 */}
            <div ref={bellWrapRef} className="relative shrink-0">
              <button
                type="button"
                onClick={toggleBell}
                aria-label={
                  bellUnreadTotal > 0 ? `새 알림 ${bellUnreadTotal}개` : "알림"
                }
                aria-expanded={bellOpen}
                title="알림"
                className={`relative h-8 w-8 sm:h-9 sm:w-9 rounded-full border flex items-center justify-center transition-all active:scale-95 ${
                  bellOpen
                    ? "bg-[#FF2E93]/20 border-[#FF2E93]/60 text-[#FF7AB8]"
                    : "bg-white/[0.07] hover:bg-white/[0.14] border-white/12 text-zinc-200 hover:text-white"
                }`}
              >
                <Bell className="w-4 h-4" />
                {bellUnreadTotal > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF2E93] text-white text-[9px] font-black leading-none flex items-center justify-center shadow-[0_0_10px_rgba(255,46,147,0.85)] ring-2 ring-[#0B0B0E]">
                    {bellUnreadTotal > 9 ? "9+" : bellUnreadTotal}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {bellOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.16, ease: "easeOut" }}
                    className="absolute right-0 top-[calc(100%+10px)] w-[302px] max-w-[calc(100vw-24px)] rounded-[24px] bg-[#14141B] backdrop-blur-2xl border border-white/15 shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden"
                  >
                    <div className="flex items-center px-4 pt-3.5 pb-2.5 border-b border-white/[0.08]">
                      <p className="text-[13px] font-black text-white">새 소식</p>
                    </div>

                    <div className="max-h-[54vh] overflow-y-auto px-2 py-2 space-y-2">
                      {noticeItems.length === 0 && commentAlerts.length === 0 && bugAlerts.length === 0 && !operatorGuideVisible ? (
                        <div className="py-8 text-center">
                          <div className="text-2xl" aria-hidden>
                            🔔
                          </div>
                          <p className="mt-2 text-[12.5px] font-bold text-white">
                            새로운 알림이 없어요
                          </p>
                          <p className="mt-1 text-[11px] text-zinc-500">
                            공지가 올라오면 여기에서 알려드릴게요.
                          </p>
                        </div>
                      ) : (
                        <>
                          {operatorGuideVisible && (
                            <div className="space-y-1.5">
                              <p className="px-2 pt-1 text-[10px] font-black tracking-wide text-[#1EC8FF]">
                                ✨ 새 기능
                              </p>
                              <button
                                type="button"
                                data-testid="bell-operator-guide"
                                onClick={openOperatorGuideFromBell}
                                className={`w-full text-left rounded-2xl px-3 py-2.5 border transition-colors ${
                                  operatorGuideIsNew
                                    ? "bg-[#1EC8FF]/10 border-[#1EC8FF]/40"
                                    : "bg-white/[0.04] border-white/[0.07]"
                                }`}
                              >
                                <div className="flex items-start gap-1.5">
                                  {operatorGuideIsNew && (
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#1EC8FF] shrink-0" />
                                  )}
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[12px] font-black text-white leading-snug">
                                      {OPERATOR_GUIDE.title}
                                    </p>
                                    <p className="text-[11px] font-semibold text-zinc-300 leading-snug whitespace-pre-wrap break-words mt-0.5">
                                      {OPERATOR_GUIDE.content}
                                    </p>
                                    <p className="text-[9.5px] font-bold text-[#7CEEFF] mt-1">
                                      눌러서 운영 현황 열기
                                    </p>
                                  </div>
                                </div>
                              </button>
                            </div>
                          )}

                          {user.is_admin && bugAlerts.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between px-2 pt-1">
                                <p className="text-[10px] font-black tracking-wide text-[#FF9B80]">
                                  🐞 앱 오류 신고
                                </p>
                                <span className="text-[9.5px] font-bold text-zinc-500">
                                  미해결 {bugOpenTotal}건
                                </span>
                              </div>
                              {bugAlerts.map((b) => (
                                <button
                                  key={b.id}
                                  type="button"
                                  onClick={openBugReportsFromBell}
                                  className={`w-full text-left rounded-2xl px-3 py-2.5 border transition-colors ${
                                    b.isNew
                                      ? "bg-[#FF6B4A]/10 border-[#FF6B4A]/38"
                                      : "bg-white/[0.04] border-white/[0.07]"
                                  }`}
                                >
                                  <div className="flex items-start gap-1.5">
                                    {b.isNew && (
                                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#FF6B4A] shrink-0" />
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="text-[10.5px] text-zinc-400 truncate">
                                        <span className="inline-block mr-1 px-1.5 py-0.5 rounded-full bg-[#FF6B4A]/18 text-[#FF9B80] font-black text-[9.5px]">
                                          {b.screen}
                                        </span>
                                        {b.reporterNickname} · {formatAlertTimeAgo(b.createdAt)}
                                      </p>
                                      <p className="text-[12px] font-bold text-white leading-snug break-words line-clamp-2 mt-0.5">
                                        {b.content}
                                      </p>
                                    </div>
                                  </div>
                                </button>
                              ))}
                            </div>
                          )}

                          {noticeItems.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="px-2 pt-1 text-[10px] font-black tracking-wide text-[#FFD600]">
                                📢 공지
                              </p>
                              {noticeItems.map((n) => (
                                <div
                                  key={n.id}
                                  className={`rounded-2xl px-3 py-2.5 border ${
                                    n.isNew
                                      ? "bg-[#FFD600]/10 border-[#FFD600]/35"
                                      : "bg-white/[0.04] border-white/[0.07]"
                                  }`}
                                >
                                  <div className="flex items-start gap-1.5">
                                    {n.isNew && (
                                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#FFD600] shrink-0" />
                                    )}
                                    <div className="min-w-0 flex-1">
                                      {n.title && (
                                        <p className="text-[12px] font-black text-white truncate">
                                          {n.title}
                                        </p>
                                      )}
                                      <p className="text-[11.5px] text-zinc-300 leading-snug whitespace-pre-wrap break-words">
                                        {n.content}
                                      </p>
                                      <p className="text-[9.5px] text-zinc-500 mt-1">
                                        {formatAlertTimeAgo(n.createdAt)}
                                      </p>
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="space-y-1.5">
                            <p className="px-2 pt-1 text-[10px] font-black tracking-wide text-[#1EC8FF]">
                              💬 내 글 댓글
                            </p>
                            {postCommentAlerts.length === 0 ? (
                              <p className="px-2 pb-1 text-[11px] font-semibold text-zinc-500">
                                새로운 댓글 알림이 없어요
                              </p>
                            ) : (
                              postCommentAlerts.map((a) => (
                                <button
                                  key={a.id}
                                  type="button"
                                  data-testid="bell-post-comment-alert"
                                  onClick={() => openBoardFromBell(a)}
                                  className={`w-full text-left rounded-2xl px-3 py-2.5 border transition-colors ${
                                    a.isNew
                                      ? "bg-[#1EC8FF]/10 border-[#1EC8FF]/35"
                                      : "bg-white/[0.04] border-white/[0.07]"
                                  }`}
                                >
                                  <div className="flex items-start gap-1.5">
                                    {a.isNew && (
                                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#1EC8FF] shrink-0" />
                                    )}
                                    <span className="text-sm leading-none shrink-0" aria-hidden>
                                      {a.authorEmoji}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p className="text-[10.5px] text-zinc-400 truncate">
                                        {a.authorNickname} · {a.postExcerpt}
                                      </p>
                                      <p className="text-[12px] font-bold text-white leading-snug break-words line-clamp-2">
                                        {a.content}
                                      </p>
                                      <p className="text-[9.5px] text-zinc-500 mt-1">
                                        {formatAlertTimeAgo(a.createdAt)}
                                      </p>
                                    </div>
                                  </div>
                                </button>
                              ))
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <p className="px-2 pt-1 text-[10px] font-black tracking-wide text-[#1EC8FF]">
                              💬 내 댓글 알림
                            </p>
                            {myCommentAlerts.length === 0 ? (
                              <p className="px-2 pb-1 text-[11px] font-semibold text-zinc-500">
                                내 댓글에 달린 새 소식이 없어요
                              </p>
                            ) : (
                              myCommentAlerts.map((a) => (
                                <button
                                  key={a.id}
                                  type="button"
                                  data-testid="bell-my-comment-alert"
                                  data-reason={a.reason}
                                  onClick={() => openBoardFromBell(a)}
                                  className={`w-full text-left rounded-2xl px-3 py-2.5 border transition-colors ${
                                    a.isNew
                                      ? "bg-[#1EC8FF]/10 border-[#1EC8FF]/35"
                                      : "bg-white/[0.04] border-white/[0.07]"
                                  }`}
                                >
                                  <div className="flex items-start gap-1.5">
                                    {a.isNew && (
                                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#1EC8FF] shrink-0" />
                                    )}
                                    <span className="text-sm leading-none shrink-0" aria-hidden>
                                      {a.authorEmoji}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`text-[9.5px] font-black tracking-wide ${
                                          a.reason === "reply_to_my_comment"
                                            ? "text-[#C4B5FD]"
                                            : "text-[#7CEEFF]"
                                        }`}
                                      >
                                        {a.reason === "reply_to_my_comment"
                                          ? "↳ 내 댓글에 대댓글"
                                          : "↳ 내 댓글 아래 새 댓글"}
                                      </p>
                                      <p className="text-[10.5px] text-zinc-400 truncate mt-0.5">
                                        {a.authorNickname} · {a.postExcerpt}
                                      </p>
                                      <p className="text-[12px] font-bold text-white leading-snug break-words line-clamp-2">
                                        {a.content}
                                      </p>
                                      <p className="text-[9.5px] text-zinc-500 mt-1">
                                        {formatAlertTimeAgo(a.createdAt)}
                                      </p>
                                    </div>
                                  </div>
                                </button>
                              ))
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* 숨김 테스트 계정으로 볼 때만 — 언제든 한 번에 내 계정으로 복귀 */}
        {isTestMode && (
          <div className="max-w-3xl mx-auto px-3.5 sm:px-4 pb-2.5">
            <div className="rounded-2xl bg-[#FFD600]/12 border border-[#FFD600]/40 px-3 py-2 flex items-center gap-2">
              <span className="text-sm shrink-0" aria-hidden="true">
                🧪
              </span>
              <p className="min-w-0 flex-1 text-[11px] sm:text-xs font-extrabold text-[#FFD600] leading-tight truncate">
                테스트 계정으로 보는 중
                <span className="font-bold text-[#FFD600]/70"> (일반 모임원 화면)</span>
              </p>
              <button
                type="button"
                onClick={handleExitTestMode}
                disabled={testExitLoading}
                className="shrink-0 px-3 py-1.5 rounded-full bg-[#FFD600] text-black text-[11px] font-black whitespace-nowrap active:scale-95 transition-transform disabled:opacity-60"
              >
                {testExitLoading ? "돌아가는 중..." : "내 계정으로 돌아가기"}
              </button>
            </div>
            {testExitError && (
              <p className="mt-1 px-1 text-[10px] font-bold text-[#FF2E93]">
                {testExitError}
              </p>
            )}
          </div>
        )}
      </header>

      {/* ================= TOP TOAST BANNERS (쪽지 · 공지 · 내 글 댓글) ================= */}
      <div className="pointer-events-none fixed top-[60px] sm:top-[72px] inset-x-0 z-50 mx-auto w-[calc(100%-20px)] max-w-md flex flex-col gap-2">
        <AnimatePresence>
          {messageBanner && (
            <motion.div
              key={messageBanner.sig}
              initial={{ opacity: 0, y: -38, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -30, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.9 }}
              className="pointer-events-auto relative"
            >
            <div
              role="button"
              tabIndex={0}
              aria-live="polite"
              aria-label={`새 익명 쪽지 ${messageBanner.count}개가 도착했어요. 눌러서 확인하기`}
              onClick={openMessagesFromBanner}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openMessagesFromBanner();
                }
              }}
              className="relative overflow-hidden rounded-2xl bg-[#1A1A23]/97 backdrop-blur-2xl border border-[#FF2E93]/45 shadow-[0_18px_50px_rgba(0,0,0,0.7)] flex items-center gap-3 pl-3 pr-2 py-2.5 cursor-pointer active:scale-[0.99] transition-transform"
            >
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#FF2E93]/18 via-transparent to-[#1EC8FF]/14"
              />
              <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF2E93] to-[#FF7AB8] flex items-center justify-center text-base shrink-0 shadow-[0_0_18px_rgba(255,46,147,0.55)]">
                💌
              </div>
              <div className="relative flex-1 min-w-0">
                <p className="text-[13px] font-black text-white leading-snug truncate">
                  새 익명 쪽지 {messageBanner.count}개가 도착했어요!
                </p>
                <p className="text-[11px] font-semibold text-zinc-400 leading-snug truncate mt-0.5">
                  {messageBanner.senderLabel} · 눌러서 확인하기
                </p>
              </div>
              <button
                type="button"
                aria-label="알림 닫기"
                onClick={(e) => {
                  e.stopPropagation();
                  closeMessageBanner();
                }}
                className="relative w-7 h-7 rounded-full bg-white/[0.07] hover:bg-white/15 text-zinc-400 hover:text-white flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              {/* 6s auto-close progress line */}
              <motion.span
                aria-hidden
                initial={{ scaleX: 1 }}
                animate={{ scaleX: 0 }}
                transition={{ duration: 6, ease: "linear" }}
                className="absolute bottom-0 inset-x-0 h-[2px] origin-left bg-gradient-to-r from-[#FF2E93] to-[#1EC8FF]"
              />
            </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {alertBanner && alertBannerMeta && (
            <motion.div
              key={alertBanner.sig}
              initial={{ opacity: 0, y: -38, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -30, scale: 0.95 }}
              transition={{ type: "spring", stiffness: 420, damping: 32, mass: 0.9 }}
              className="pointer-events-auto relative"
            >
              <div
                role="button"
                tabIndex={0}
                aria-live="polite"
                aria-label={alertBannerMeta.aria}
                onClick={handleAlertBannerClick}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleAlertBannerClick();
                  }
                }}
                className={`relative overflow-hidden rounded-2xl bg-[#1A1A23]/97 backdrop-blur-2xl shadow-[0_18px_50px_rgba(0,0,0,0.7)] flex items-center gap-3 pl-3 pr-2 py-2.5 cursor-pointer active:scale-[0.99] transition-transform border ${alertBannerMeta.border}`}
              >
                <span
                  aria-hidden
                  className={`pointer-events-none absolute inset-0 bg-gradient-to-r via-transparent ${alertBannerMeta.gradient}`}
                />
                <div
                  className={`relative w-9 h-9 rounded-xl flex items-center justify-center text-base shrink-0 ${alertBannerMeta.iconBg}`}
                >
                  {alertBannerMeta.emoji}
                </div>
                <div className="relative flex-1 min-w-0">
                  <p className="text-[13px] font-black text-white leading-snug truncate">
                    {alertBannerMeta.title}
                  </p>
                  <p className="text-[11px] font-semibold text-zinc-400 leading-snug truncate mt-0.5">
                    {alertBannerMeta.sub}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="알림 닫기"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeAlertBanner();
                  }}
                  className="relative w-7 h-7 rounded-full bg-white/[0.07] hover:bg-white/15 text-zinc-400 hover:text-white flex items-center justify-center shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                <motion.span
                  aria-hidden
                  initial={{ scaleX: 1 }}
                  animate={{ scaleX: 0 }}
                  transition={{ duration: 7, ease: "linear" }}
                  className={`absolute bottom-0 inset-x-0 h-[2px] origin-left bg-gradient-to-r ${alertBannerMeta.bar}`}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* ================= MAIN TAB CONTENT ================= */}
      <main className="relative max-w-3xl mx-auto px-3 sm:px-4 pt-3.5 sm:pt-5 min-h-[calc(100svh-3.25rem)]">
        {/* 홈 탭은 다른 탭으로 가도 언마운트하지 않는다 — 다시 마운트되면 초기값으로
            한 번 그려졌다가 API 응답과 함께 마니또 문구·카드 순서가 바뀌는 "슈슉"
            깜빡임이 생긴다. 화면만 숨겨 두고, 홈으로 돌아오면 isActive로 조용히
            최신 숫자만 다시 받아 온다. */}
        <div className={activeTab === "main" ? "block" : "hidden"}>
          <MainHomeTab
            currentUser={user}
            unreadCount={unreadCount}
            isActive={activeTab === "main"}
            onNavigateTab={(tab) => navigateTab(tab)}
            onStartAnonymousChat={handleStartAnonymousChat}
            onOpenBugReport={handleOpenBugReport}
            operatorModalOpen={operatorModalOpen}
            onOpenOperatorModal={openOperatorModal}
            onCloseOperatorModal={closeOperatorModal}
            swimModalOpen={swimModalOpen}
            onOpenSwimModal={openSwimModal}
            onCloseSwimModal={closeSwimModal}
          />
        </div>
        {(activeTab === "bucket" ||
          activeTab === "suggestions" ||
          activeTab === "games") && (
          <div className="space-y-4 touch-pan-y" {...moreSwipe}>
            {/* Clean 3-Menu Switcher inside 더보기 */}
            <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-full bg-[#14141C] border border-white/12 shadow-lg">
              <button
                type="button"
                onClick={() => navigateTab("bucket")}
                className={`py-2.5 px-2 rounded-full text-xs font-black flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  activeTab === "bucket"
                    ? "bg-[#00E5FF] text-black shadow-[0_4px_16px_rgba(0,229,255,0.35)]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Waves className="w-3.5 h-3.5 shrink-0" />
                버킷리스트
              </button>
              <button
                type="button"
                onClick={() => navigateTab("suggestions")}
                className={`py-2.5 px-2 rounded-full text-xs font-black flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  activeTab === "suggestions"
                    ? "bg-[#FFD600] text-black shadow-[0_4px_16px_rgba(255,214,0,0.35)]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                익명 건의함
              </button>
              <button
                type="button"
                onClick={() => navigateTab("games")}
                className={`py-2.5 px-2 rounded-full text-xs font-black flex items-center justify-center gap-1 transition-all whitespace-nowrap ${
                  activeTab === "games"
                    ? "bg-[#FF2E93] text-white shadow-[0_4px_16px_rgba(255,46,147,0.35)]"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                <Beer className="w-3.5 h-3.5 shrink-0" />
                미니게임
              </button>
            </div>

            {/* 슬라이드가 화면 밖으로 삐져나가도 문서 폭을 밀어내지 않도록
                이 상자 안에서 잘라 낸다 (fixed 하단 독 흔들림 방지) */}
            <div className="-mx-3 overflow-x-clip px-3 sm:-mx-4 sm:px-4">
              <AnimatePresence mode="wait" initial={false} custom={moreSlideDir}>
                <motion.div
                  key={activeTab}
                  custom={moreSlideDir}
                  variants={MORE_PANEL_SLIDE}
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className="space-y-4"
                >
                  {activeTab === "bucket" && (
                    <BucketListTab currentUser={user} />
                  )}
                  {activeTab === "suggestions" && (
                    <SuggestionsTab currentUser={user} />
                  )}
                  {activeTab === "games" && (
                    <PartyMiniGamesStage isAdmin={user.is_admin} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}
        {activeTab === "members" && (
          <MembersTab
            currentUser={user}
            onStartAnonymousChat={handleStartAnonymousChat}
          />
        )}
        {activeTab === "awards" && <AwardsTab currentUser={user} />}
        {activeTab === "rolling" && (
          <RollingPaperTab
            currentUser={user}
            onDetailOpenChange={handleDetailOpenChange}
            registerDetailClose={registerDetailClose}
          />
        )}
        {activeTab === "board" && (
          <BoardTab
            currentUser={user}
            onDetailOpenChange={handleDetailOpenChange}
            registerDetailClose={registerDetailClose}
            jumpTarget={boardJump}
            onJumpConsumed={() => setBoardJump(null)}
          />
        )}
        {activeTab === "messages" && (
          <MessagesTab
            currentUser={user}
            initialRecipientName={chatTarget}
            onConsumedInitialRecipient={() => setChatTarget(null)}
            initialThreadId={jumpThreadId}
            onConsumedInitialThread={() => setJumpThreadId(null)}
            onReadStateChange={checkUnreadMessages}
            onDetailOpenChange={handleDetailOpenChange}
            registerDetailClose={registerDetailClose}
          />
        )}
      </main>

      {/* ================= BOTTOM FLOATING SPOTIFY DOCK ================= */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 dock-fade h-[calc(env(safe-area-inset-bottom,0px)+6rem)]"
      />
      <nav className="app-dock fixed left-1/2 -translate-x-1/2 z-30 w-[calc(100%-16px)] max-w-xl p-px rounded-full bg-gradient-to-b from-white/[0.16] via-white/[0.07] to-transparent shadow-[0_14px_40px_rgba(0,0,0,0.75)]">
        <div className="grid grid-cols-6 gap-0.5 p-1 sm:p-1.5 rounded-full bg-[#16161F]/95 backdrop-blur-2xl">
          {navItems.map((item) => {
            const active =
              item.isActive !== undefined
                ? item.isActive
                : activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={`relative py-2 sm:py-2.5 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all ${
                  active ? "text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                {active && (
                  <motion.div
                    layoutId="activeDockPill"
                    transition={{ type: "spring", stiffness: 360, damping: 28 }}
                    className="absolute inset-0 rounded-full bg-[#1EC8FF] shadow-[0_4px_20px_rgba(30,200,255,0.4)]"
                  />
                )}
                <span className="relative z-10">
                  {item.icon}
                  {item.id === "board" && boardUnreadCount > 0 && (
                    <span
                      aria-label={`새 게시글 ${boardUnreadCount}개`}
                      className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-[#FF2E93] text-white text-[9px] font-black leading-none flex items-center justify-center shadow-[0_0_10px_rgba(255,46,147,0.8)] ring-2 ring-[#16161F]"
                    >
                      {boardUnreadCount > 9 ? "9+" : boardUnreadCount}
                    </span>
                  )}
                </span>
                <span className="relative z-10 text-[8.5px] sm:text-[10px] font-black tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ================= MY PROFILE / PIN / LOGOUT MODAL ================= */}
      <AnimatePresence>
        {profileModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => closeProfileModal()}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-[30px] bg-[#16161F] border border-white/15 p-6 space-y-5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-11 h-11 rounded-2xl bg-[#1EC8FF]/15 border border-[#1EC8FF]/35 flex items-center justify-center text-2xl">
                    {user.nickname_emoji}
                  </span>
                  <div>
                    <h3 className="text-lg font-black text-white">
                      {user.name}
                      {user.is_admin && (
                        <span className="ml-2 text-[10px] px-2 py-0.5 rounded-full bg-[#FFD600] text-black font-black">
                          ADMIN
                        </span>
                      )}
                    </h3>
                    <p className="text-xs font-bold text-[#1EC8FF]">
                      익명 닉네임: {user.nickname}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => closeProfileModal()}
                  className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-zinc-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-black/40 border border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setModalView("profile");
                    setModalMessage("");
                  }}
                  className={`py-2 rounded-full text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                    modalView === "profile"
                      ? "bg-white text-black"
                      : "text-zinc-400"
                  }`}
                >
                  <UserPen className="w-3.5 h-3.5" />
                  프로필 수정
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setModalView("pin");
                    setModalMessage("");
                  }}
                  className={`py-2 rounded-full text-xs font-extrabold flex items-center justify-center gap-1.5 ${
                    modalView === "pin"
                      ? "bg-white text-black"
                      : "text-zinc-400"
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  비밀번호 변경
                </button>
              </div>

              {modalView === "profile" ? (
                <form onSubmit={handleSaveProfile} className="space-y-3">
                  {/* Anonymous Nickname (Locked once set) */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-zinc-300">
                        익명 닉네임
                      </label>
                      {user.nickname_locked ? (
                        <span className="text-[10px] font-bold text-zinc-500 flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          확정 완료 · 변경 불가
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-[#FFD600]">
                          저장 시 확정되며 이후 변경 불가
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      maxLength={14}
                      disabled={user.nickname_locked}
                      value={user.nickname_locked ? user.nickname : editNickname}
                      onChange={(e) => setEditNickname(e.target.value)}
                      className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm font-bold text-white disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:border-[#1EC8FF]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#1EC8FF]">
                        MBTI
                      </label>
                      <select
                        value={mbti}
                        onChange={(e) => setMbti(e.target.value)}
                        className="w-full rounded-xl bg-[#1F1F2B] border border-white/12 px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-[#1EC8FF]"
                      >
                        <option value="">선택</option>
                        {MBTI_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-[#1EC8FF]">
                        몇년생
                      </label>
                      <select
                        value={age}
                        onChange={(e) => setAge(e.target.value)}
                        className="w-full rounded-xl bg-[#1F1F2B] border border-white/12 px-3 py-2.5 text-sm font-bold text-white focus:outline-none focus:border-[#1EC8FF]"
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
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#00E5FF]">
                      최애 수영장
                    </label>
                    <input
                      type="text"
                      value={favoritePool}
                      onChange={(e) => setFavoritePool(e.target.value)}
                      className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#00E5FF]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#FF2E93]">
                      요즘 수영 외 빠져 있는 것
                    </label>
                    <input
                      type="text"
                      value={obsession}
                      onChange={(e) => setObsession(e.target.value)}
                      className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FF2E93]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-[#FFD600]">
                      2027년 목표
                    </label>
                    <textarea
                      rows={2}
                      value={goal2027}
                      onChange={(e) => setGoal2027(e.target.value)}
                      className="w-full rounded-xl bg-white/[0.06] border border-white/12 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#FFD600] resize-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={modalSaving}
                    className="w-full py-3 rounded-full bg-[#1EC8FF] text-black font-black text-sm"
                  >
                    {modalSaving ? "저장 중..." : "프로필 저장"}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleChangePin} className="space-y-3">
                  <PinInput
                    label="현재 비밀번호 4자리"
                    value={currentPin}
                    onChange={setCurrentPin}
                  />
                  <PinInput
                    label="새 비밀번호 4자리"
                    value={newPin}
                    onChange={setNewPin}
                  />
                  <PinInput
                    label="새 비밀번호 확인"
                    value={confirmNewPin}
                    onChange={setConfirmNewPin}
                    matchState={
                      confirmNewPin.length === 4
                        ? newPin === confirmNewPin
                          ? "match"
                          : "mismatch"
                        : "idle"
                    }
                  />
                  <button
                    type="submit"
                    disabled={modalSaving}
                    className="w-full py-3 rounded-full bg-[#1EC8FF] text-black font-black text-sm"
                  >
                    {modalSaving ? "변경 중..." : "비밀번호 변경"}
                  </button>
                </form>
              )}

              {modalMessage && (
                <p className="text-center text-xs font-bold text-[#1EC8FF]">
                  {modalMessage}
                </p>
              )}

              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 rounded-full bg-white/[0.05] hover:bg-[#FF2E93]/15 border border-white/10 text-xs font-bold text-zinc-300 hover:text-[#FF7AB8] flex items-center justify-center gap-1.5 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                로그아웃
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================= 앱 오류 신고 모달 (홈 카드에서 열린다) ================= */}
      <AnimatePresence>
        {bugReportOpen && (
          <BugReportModal onClose={handleCloseBugReport} onSubmitted={checkBugReports} />
        )}
      </AnimatePresence>

      {/* Mandatory PIN Reset Modal after Admin Reset */}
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
    </div>
  );
}
