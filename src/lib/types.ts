export interface UserRecord {
  id: string;
  name: string;
  pin_hash: string;
  nickname: string;
  nickname_emoji: string;
  nickname_locked: boolean;
  is_admin: boolean;
  profile_completed: boolean;
  mbti: string;
  age: string;
  favorite_pool: string;
  current_obsession: string;
  goal_2027: string;
  card_theme: number;
  created_at: string;
}

export interface PublicUser {
  id: string;
  name: string;
  nickname: string;
  nickname_emoji: string;
  nickname_locked: boolean;
  is_admin: boolean;
  profile_completed: boolean;
  pin_reset_required?: boolean;
  mbti: string;
  age: string;
  favorite_pool: string;
  current_obsession: string;
  goal_2027: string;
  card_theme: number;
  created_at: string;
}

export interface MemberCardData {
  name: string;
  registered: boolean;
  profile_completed: boolean;
  mbti: string;
  age: string;
  favorite_pool: string;
  current_obsession: string;
  goal_2027: string;
  card_theme: number;
  is_admin: boolean;
}

export interface AppSettings {
  voting_closed: boolean;
  results_revealed: boolean;
  rolling_papers_revealed?: boolean;
  awards_open?: boolean;
  minigames_open?: boolean;
  /** 전역 마니또 공개 여부 (false = 비공개 잠금, 기본값) */
  manito_revealed?: boolean;
  /** 메인 화면 최상단 실시간 어워즈 라이브 배너 공개 여부 */
  live_banner_open?: boolean;
  updated_at: string;
}

export type QuestionType = "member" | "free";

export interface QuestionRecord {
  id: string;
  order_index: number;
  text: string;
  tag: string;
  question_type: QuestionType;
  placeholder: string;
  theme_index: number;
}

export interface VoteRecord {
  id: string;
  question_id: string;
  voter_id: string;
  target_name: string | null;
  reason: string;
  updated_at: string;
}

export interface RankedCandidate {
  rank: number;
  name: string;
  count: number;
  percentage: number;
  reasons: string[];
  card_theme: number;
}

/**
 * 관리자가 나중에 채워 넣는 캐스팅 카드 정보(캐릭터·연예인 이름, 작품, 구분, 포스터 이미지).
 * 투표 자체는 익명이고, 카드 한 장(=투표 1건)의 매칭 정보만 담는다.
 */
export interface CastingMetaEntry {
  matchedName?: string;
  workTitle?: string;
  kindLabel?: string;
  imageUrl?: string;
}

/** 캐스팅 보드 카드 한 장 = 투표 1건 (모임원 실명 + 매칭 + 이유) */
export interface CastingCard {
  /** 투표에 고정으로 붙는 키 (모임원 이름 + 짧은 투표 id). 관리자 화면에서 매칭 정보를 연결할 때 쓴다. */
  key: string;
  targetName: string;
  reason: string;
  matchedName: string;
  workTitle: string;
  kindLabel: string;
  imageUrl: string;
}

export interface QuestionResult {
  question: QuestionRecord;
  totalVotes: number;
  rankings: RankedCandidate[];
  freeResponses: string[];
  /** CASTING CALL 질문에서만 채워진다 (투표 1건당 카드 1장). */
  castingCards?: CastingCard[];
}

export interface PostRecord {
  id: string;
  author_id: string;
  author_nickname: string;
  author_emoji: string;
  title: string;
  content: string;
  image_url?: string | null;
  likes: string[];
  created_at: string;
}

export interface CommentRecord {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_id: string;
  author_nickname: string;
  author_emoji: string;
  content: string;
  created_at: string;
}

export interface PublicComment {
  id: string;
  post_id: string;
  parent_id: string | null;
  author_nickname: string;
  author_emoji: string;
  content: string;
  created_at: string;
  is_mine: boolean;
}

export interface PublicPost {
  id: string;
  author_nickname: string;
  author_emoji: string;
  title: string;
  content: string;
  image_url?: string | null;
  like_count: number;
  liked_by_me: boolean;
  comment_count: number;
  created_at: string;
  is_mine: boolean;
  comments?: PublicComment[];
}

/** 관리자가 올리는 모임원 공지 — 홈 상단 종(🔔) 알림으로 전달된다 */
export interface AdminNotice {
  id: string;
  title: string;
  content: string;
  created_at: string;
}

/** 오류 신고 처리 상태 — open이면 관리자 종(🔔)에 미해결로 뜬다 */
export type BugReportStatus = "open" | "resolved";

/**
 * 모임원이 홈의 `오류 신고` 카드로 남긴 신고 한 건.
 * 관리자(김민재)에게만 전달되고 게시판에는 절대 노출되지 않는다.
 */
export interface BugReport {
  id: string;
  /** 어느 화면에서 문제가 생겼는지 (BUG_REPORT_SCREENS 중 하나) */
  screen: string;
  content: string;
  reporter_name: string;
  reporter_nickname: string;
  status: BugReportStatus;
  created_at: string;
}

export interface ThreadRecord {
  id: string;
  initiator_id: string;
  initiator_nickname: string;
  initiator_emoji: string;
  recipient_name: string;
  last_message_at: string;
  created_at: string;
}

export interface MessageRecord {
  id: string;
  thread_id: string;
  sender_id: string;
  sender_role: "initiator" | "recipient";
  content: string;
  created_at: string;
}

export interface PublicThreadSummary {
  id: string;
  my_role: "initiator" | "recipient";
  /** If initiator: recipient's real name. If recipient: anonymous label (익명 1, 익명 2...). */
  display_name: string;
  display_emoji: string;
  is_partner_anonymous: boolean;
  last_message: string;
  last_message_id: string;
  last_message_is_mine: boolean;
  last_message_at: string;
  message_count: number;
}

export interface PublicMessage {
  id: string;
  thread_id: string;
  sender_role: "initiator" | "recipient";
  is_mine: boolean;
  is_read?: boolean;
  content: string;
  created_at: string;
}

export interface RollingPaperRecord {
  id: string;
  target_name: string;
  author_id: string;
  content: string;
  color_index: number;
  created_at: string;
}

export interface PublicRollingPaper {
  id: string;
  target_name: string;
  content: string;
  color_index: number;
  created_at: string;
  is_mine: boolean;
  locked?: boolean;
}

/**
 * 버킷리스트·익명 건의함 댓글 — 두 공간 모두 완전 익명이므로
 * 작성자 id·닉네임·이모지를 절대 담지 않는다. 본인 댓글 삭제용 is_mine만 내려준다.
 */
export interface PublicAnonymousComment {
  id: string;
  content: string;
  created_at: string;
  is_mine: boolean;
}

export interface PublicBucketItem {
  id: string;
  category: string;
  content: string;
  vote_count: number;
  voted_by_me: boolean;
  is_mine: boolean;
  created_at: string;
  comment_count: number;
  comments: PublicAnonymousComment[];
}

export interface PublicSuggestionItem {
  id: string;
  category: string;
  content: string;
  vote_count: number;
  voted_by_me: boolean;
  is_mine: boolean;
  created_at: string;
  comment_count: number;
  comments: PublicAnonymousComment[];
}

export interface ManitoAssignmentRecord {
  giver_name: string;
  receiver_name: string;
  revealed: boolean;
  created_at: string;
}
