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

export interface QuestionResult {
  question: QuestionRecord;
  totalVotes: number;
  rankings: RankedCandidate[];
  freeResponses: string[];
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

export interface PublicBucketItem {
  id: string;
  category: string;
  content: string;
  author_nickname: string;
  author_emoji: string;
  vote_count: number;
  voted_by_me: boolean;
  is_mine: boolean;
  created_at: string;
}

export interface PublicSuggestionItem {
  id: string;
  category: string;
  content: string;
  vote_count: number;
  voted_by_me: boolean;
  is_mine: boolean;
  created_at: string;
}

export interface ManitoAssignmentRecord {
  giver_name: string;
  receiver_name: string;
  revealed: boolean;
  created_at: string;
}
