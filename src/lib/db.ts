import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  ADJECTIVES,
  ADMIN_INITIAL_PIN,
  ADMIN_NAME,
  ALLOWED_MEMBERS,
  ANIMALS,
  DEFAULT_MANITO_EXCLUDED,
  DEFAULT_QUESTIONS,
  getMemberThemeIndex,
  isCastingQuestion,
} from "./constants";
import { hashPin, isPinResetRequired } from "./auth";
import { TEST_EMOJI, TEST_MEMBER_NAME, TEST_NICKNAME } from "./constants";
import {
  DEFAULT_MINIGAME_CONFIG,
  type MiniGameConfig,
} from "./minigameDefaults";
import {
  STANDINGS_SUMMARIES_TITLE,
  parseStandingsSummaries,
  type StandingsSummaryMeta,
} from "./standingsSummaries";
import {
  DEFAULT_LIVE_STAGE_STATE,
  type LiveStageState,
} from "./presentFlow";
import { parseSwimVoteStore, type SwimVoteStore } from "./swimVote";
import {
  SWIM_PUSH_TITLE,
  parseSwimPushStore,
  type SwimPushStore,
} from "./swimPush";
import type {
  AdminNotice,
  AppSettings,
  BugReport,
  BugReportStatus,
  CastingCard,
  CastingMetaEntry,
  CommentRecord,
  ManitoAssignmentRecord,
  MessageRecord,
  PostRecord,
  PublicUser,
  QuestionRecord,
  QuestionResult,
  QuestionType,
  RankedCandidate,
  RollingPaperRecord,
  ThreadRecord,
  UserRecord,
  VoteRecord,
} from "./types";

// ============================================================
// Storage Mode Detection (Supabase in Prod / Local JSON in Dev)
// ============================================================

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

let cachedSupabase: SupabaseClient | null = null;
function getSupabase(): SupabaseClient {
  if (!cachedSupabase) {
    cachedSupabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
      }
    );
  }
  return cachedSupabase;
}

// ============================================================
// Local JSON Store Fallback (for instant preview before DB setup)
// ============================================================

interface LocalStore {
  users: UserRecord[];
  settings: AppSettings;
  questions: QuestionRecord[];
  votes: VoteRecord[];
  posts: PostRecord[];
  comments: CommentRecord[];
  threads: ThreadRecord[];
  messages: MessageRecord[];
  rolling_papers?: RollingPaperRecord[];
  manito_assignments?: ManitoAssignmentRecord[];
}

const LOCAL_DB_PATH = path.join(process.cwd(), ".local-db.json");

/**
 * Generates a single random derangement cycle for the attending participants
 * (Fisher-Yates shuffle -> m[i] gives to m[(i+1)%n]).
 * Guarantees: 0 self-assignments, 0 overlaps, 1:1 bijection.
 */
function generateManitoCycle(participants?: readonly string[]): ManitoAssignmentRecord[] {
  const defaultPool = ALLOWED_MEMBERS.filter(
    (name) => !DEFAULT_MANITO_EXCLUDED.includes(name)
  );
  const pool = [...(participants && participants.length >= 2 ? participants : defaultPool)];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const now = new Date().toISOString();
  return pool.map((giver, idx) => ({
    giver_name: giver,
    receiver_name: pool[(idx + 1) % pool.length],
    revealed: false,
    created_at: now,
  }));
}

function pickUniqueNicknameFromList(existingNicknames: Set<string>): {
  nickname: string;
  emoji: string;
} {
  for (let attempt = 0; attempt < 200; attempt++) {
    const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
    const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
    const candidate = `${adj} ${animal.name}`;
    if (!existingNicknames.has(candidate)) {
      return { nickname: candidate, emoji: animal.emoji };
    }
  }
  // Exhaustive fallback
  for (const adj of ADJECTIVES) {
    for (const animal of ANIMALS) {
      const candidate = `${adj} ${animal.name}`;
      if (!existingNicknames.has(candidate)) {
        return { nickname: candidate, emoji: animal.emoji };
      }
    }
  }
  return { nickname: `반짝이는 수달 ${Date.now() % 1000}`, emoji: "🦦" };
}

function createInitialLocalStore(): LocalStore {
  const now = new Date().toISOString();
  const adminUser: UserRecord = {
    id: crypto.randomUUID(),
    name: ADMIN_NAME,
    pin_hash: hashPin(ADMIN_INITIAL_PIN),
    nickname: "반짝이는 수달",
    nickname_emoji: "🦦",
    nickname_locked: false,
    is_admin: true,
    profile_completed: false,
    mbti: "",
    age: "",
    favorite_pool: "",
    current_obsession: "",
    goal_2027: "",
    card_theme: getMemberThemeIndex(ADMIN_NAME),
    created_at: now,
  };

  const questions: QuestionRecord[] = DEFAULT_QUESTIONS.map((q) => ({
    id: crypto.randomUUID(),
    order_index: q.order_index,
    text: q.text,
    tag: q.tag,
    question_type: q.question_type,
    placeholder: q.placeholder,
    theme_index: q.theme_index,
  }));

  return {
    users: [adminUser],
    settings: {
      voting_closed: false,
      results_revealed: false,
      updated_at: now,
    },
    questions,
    votes: [],
    posts: [],
    comments: [],
    threads: [],
    messages: [],
    rolling_papers: [],
    manito_assignments: generateManitoCycle(),
  };
}

function readLocalStore(): LocalStore {
  if (!fs.existsSync(LOCAL_DB_PATH)) {
    const initial = createInitialLocalStore();
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  try {
    const raw = fs.readFileSync(LOCAL_DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as LocalStore;
    // Ensure admin exists
    if (!parsed.users.some((u) => u.name === ADMIN_NAME)) {
      const existing = new Set(parsed.users.map((u) => u.nickname));
      const { nickname, emoji } = pickUniqueNicknameFromList(existing);
      parsed.users.push({
        id: crypto.randomUUID(),
        name: ADMIN_NAME,
        pin_hash: hashPin(ADMIN_INITIAL_PIN),
        nickname,
        nickname_emoji: emoji,
        nickname_locked: false,
        is_admin: true,
        profile_completed: false,
        mbti: "",
        age: "",
        favorite_pool: "",
        current_obsession: "",
        goal_2027: "",
        card_theme: getMemberThemeIndex(ADMIN_NAME),
        created_at: new Date().toISOString(),
      });
      writeLocalStore(parsed);
    }
    return parsed;
  } catch {
    const initial = createInitialLocalStore();
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
}

function writeLocalStore(store: LocalStore): void {
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(store, null, 2), "utf8");
}

// ============================================================
// Auto-Seed for Supabase (runs once lazily on first DB access)
// ============================================================

let supabaseSeeded = false;
let supabaseSeedPromise: Promise<void> | null = null;

async function ensureSupabaseSeeded(): Promise<void> {
  if (supabaseSeeded || !isSupabaseConfigured()) return;
  if (supabaseSeedPromise) return supabaseSeedPromise;

  supabaseSeedPromise = (async () => {
    const sb = getSupabase();

    // 1. Ensure admin user 김민재 exists with initial PIN 2917 (name is UNIQUE)
    const { data: adminRow } = await sb
      .from("users")
      .select("id")
      .eq("name", ADMIN_NAME)
      .maybeSingle();

    if (!adminRow) {
      const { data: existingUsers } = await sb.from("users").select("nickname");
      const existing = new Set(
        (existingUsers || []).map((u: { nickname: string }) => u.nickname)
      );
      const { nickname, emoji } = pickUniqueNicknameFromList(existing);
      await sb.from("users").upsert(
        {
          name: ADMIN_NAME,
          pin_hash: hashPin(ADMIN_INITIAL_PIN),
          nickname,
          nickname_emoji: emoji,
          nickname_locked: false,
          is_admin: true,
          profile_completed: false,
          mbti: "",
          age: "",
          favorite_pool: "",
          current_obsession: "",
          goal_2027: "",
          card_theme: getMemberThemeIndex(ADMIN_NAME),
        },
        { onConflict: "name", ignoreDuplicates: true }
      );
    }

    // 2. Ensure default 12 questions exist if table is empty (only insert missing texts)
    const { data: existingQuestions } = await sb
      .from("questions")
      .select("id, text");

    if (!existingQuestions || existingQuestions.length === 0) {
      await sb.from("questions").insert(
        DEFAULT_QUESTIONS.map((q) => ({
          order_index: q.order_index,
          text: q.text,
          tag: q.tag,
          question_type: q.question_type,
          placeholder: q.placeholder,
          theme_index: q.theme_index,
        }))
      );
    }

    // 3. Ensure app_settings row id=1 exists
    await sb
      .from("app_settings")
      .upsert(
        { id: 1, voting_closed: false, results_revealed: false },
        { onConflict: "id", ignoreDuplicates: true }
      );

    supabaseSeeded = true;
  })();

  try {
    await supabaseSeedPromise;
  } finally {
    supabaseSeedPromise = null;
  }
}

// ============================================================
// Public Helpers
// ============================================================

const IMG_PREFIX = "__IMG__:";
const BUCKET_PREFIX = "__BUCKET__:";
const SUGGEST_PREFIX = "__SUGGEST__:";
const MINIGAME_TITLE = "__MINIGAME_DATA__";
const ROLLING_REVEAL_TITLE = "__ROLLING_REVEALED__";
const EXTRA_FLAGS_TITLE = "__EXTRA_FLAGS__";
const CASTING_META_TITLE = "__CASTING_META__";
const LIVE_STAGE_TITLE = "__LIVE_STAGE_STATE__";
const LIVE_STAGE_DEMO_TITLE = "__LIVE_STAGE_DEMO__";
const LIVE_CHAT_TITLE = "__LIVE_STAGE_CHAT__";
const LIVE_CHAT_DEMO_TITLE = "__LIVE_STAGE_CHAT_DEMO__";
const LIVE_PRESENCE_TITLE = "__LIVE_STAGE_PRESENCE__";
const LIVE_PRESENCE_DEMO_TITLE = "__LIVE_STAGE_PRESENCE_DEMO__";
const ADMIN_NOTICES_TITLE = "__ADMIN_NOTICES__";
const BUG_REPORTS_TITLE = "__BUG_REPORTS__";
const SWIM_VOTE_TITLE = "__SWIM_VOTE__";
const SWIM_PUSH_ROW_TITLE = SWIM_PUSH_TITLE;

export function isBucketRow(raw: { title?: string | null }): boolean {
  return typeof raw.title === "string" && raw.title.startsWith(BUCKET_PREFIX);
}

export function isSuggestRow(raw: { title?: string | null }): boolean {
  return typeof raw.title === "string" && raw.title.startsWith(SUGGEST_PREFIX);
}

function isMiniGameRow(raw: { title?: string | null }): boolean {
  return raw.title === MINIGAME_TITLE;
}

function isRollingRevealRow(raw: { title?: string | null }): boolean {
  return raw.title === ROLLING_REVEAL_TITLE;
}

function isExtraFlagsRow(raw: { title?: string | null }): boolean {
  return raw.title === EXTRA_FLAGS_TITLE;
}

function isCastingMetaRow(raw: { title?: string | null }): boolean {
  return raw.title === CASTING_META_TITLE;
}

function isAdminNoticesRow(raw: { title?: string | null }): boolean {
  return raw.title === ADMIN_NOTICES_TITLE;
}

function isBugReportsRow(raw: { title?: string | null }): boolean {
  return raw.title === BUG_REPORTS_TITLE;
}

function isStandingsSummariesRow(raw: { title?: string | null }): boolean {
  return raw.title === STANDINGS_SUMMARIES_TITLE;
}

function isSwimVoteRow(raw: { title?: string | null }): boolean {
  return raw.title === SWIM_VOTE_TITLE;
}

function isSwimPushRow(raw: { title?: string | null }): boolean {
  return raw.title === SWIM_PUSH_ROW_TITLE;
}

function isLiveStageRow(raw: { title?: string | null }): boolean {
  return (
    raw.title === LIVE_STAGE_TITLE ||
    raw.title === LIVE_STAGE_DEMO_TITLE ||
    raw.title === LIVE_CHAT_TITLE ||
    raw.title === LIVE_CHAT_DEMO_TITLE ||
    raw.title === LIVE_PRESENCE_TITLE ||
    raw.title === LIVE_PRESENCE_DEMO_TITLE
  );
}

function isSpecialBoardRow(raw: { title?: string | null }): boolean {
  return (
    isBucketRow(raw) ||
    isSuggestRow(raw) ||
    isMiniGameRow(raw) ||
    isRollingRevealRow(raw) ||
    isExtraFlagsRow(raw) ||
    isCastingMetaRow(raw) ||
    isAdminNoticesRow(raw) ||
    isBugReportsRow(raw) ||
    isStandingsSummariesRow(raw) ||
    isSwimVoteRow(raw) ||
    isSwimPushRow(raw) ||
    isLiveStageRow(raw)
  );
}

/** 캐스팅 카드 키 — 실명 + 투표 id 앞 8자. 투표가 추가·수정돼도 카드에 붙은 매칭 정보가 흔들리지 않는다. */
export function castingCardKey(targetName: string, voteId: string): string {
  const shortId = voteId.replace(/-/g, "").slice(0, 8);
  return `${targetName}#${shortId}`;
}

const CASTING_META_MAX: Record<keyof CastingMetaEntry, number> = {
  matchedName: 40,
  workTitle: 40,
  kindLabel: 20,
  imageUrl: 600,
};

/** 빈 값은 버리고 길이만 잘라서 저장한다 (잘못된 값이 들어와도 화면이 깨지지 않게). */
function cleanCastingMeta(entry: CastingMetaEntry): CastingMetaEntry {
  const cleaned: CastingMetaEntry = {};
  (Object.keys(CASTING_META_MAX) as Array<keyof CastingMetaEntry>).forEach((field) => {
    const raw = entry?.[field];
    if (typeof raw !== "string") return;
    const value = raw.trim().slice(0, CASTING_META_MAX[field]);
    if (value) cleaned[field] = value;
  });
  return cleaned;
}

function parseCastingMeta(raw: string | null | undefined): Record<string, CastingMetaEntry> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, CastingMetaEntry> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== "object") continue;
      const cleaned = cleanCastingMeta(value as CastingMetaEntry);
      if (Object.keys(cleaned).length > 0) out[key] = cleaned;
    }
    return out;
  } catch {
    return {};
  }
}

const NOTICE_TITLE_MAX = 80;
const NOTICE_CONTENT_MAX = 600;
const NOTICE_LIMIT = 40;

function parseAdminNotices(raw: string | null | undefined): AdminNotice[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: AdminNotice[] = [];
    parsed.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const entry = item as Record<string, unknown>;
      const content = typeof entry.content === "string" ? entry.content.trim() : "";
      if (!content) return;
      const createdAt =
        typeof entry.created_at === "string"
          ? entry.created_at
          : new Date().toISOString();
      out.push({
        id:
          typeof entry.id === "string" && entry.id
            ? entry.id
            : `notice-${createdAt}-${index}`,
        title: typeof entry.title === "string" ? entry.title.trim().slice(0, NOTICE_TITLE_MAX) : "",
        content: content.slice(0, NOTICE_CONTENT_MAX),
        created_at: createdAt,
      });
    });
    return out
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, NOTICE_LIMIT);
  } catch {
    return [];
  }
}

const BUG_REPORT_CONTENT_MAX = 500;
const BUG_REPORTS_LIMIT = 200;

/** 숨김 행(JSON 배열)에 쌓인 오류 신고를 읽는다. 잘못된 항목은 건너뛴다. */
function parseBugReports(raw: string | null | undefined): BugReport[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: BugReport[] = [];
    parsed.forEach((item, index) => {
      if (!item || typeof item !== "object") return;
      const entry = item as Record<string, unknown>;
      const content = typeof entry.content === "string" ? entry.content.trim() : "";
      if (!content) return;
      const createdAt =
        typeof entry.created_at === "string"
          ? entry.created_at
          : new Date().toISOString();
      const status: BugReportStatus = entry.status === "resolved" ? "resolved" : "open";
      out.push({
        id:
          typeof entry.id === "string" && entry.id
            ? entry.id
            : `bug-${createdAt}-${index}`,
        screen: typeof entry.screen === "string" ? entry.screen.trim().slice(0, 20) : "기타",
        content: content.slice(0, BUG_REPORT_CONTENT_MAX),
        reporter_name: typeof entry.reporter_name === "string" ? entry.reporter_name : "",
        reporter_nickname:
          typeof entry.reporter_nickname === "string" ? entry.reporter_nickname : "",
        status,
        created_at: createdAt,
      });
    });
    return out
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, BUG_REPORTS_LIMIT);
  } catch {
    return [];
  }
}

function decodePostRecord(raw: PostRecord): PostRecord {
  if (raw.image_url) return raw;
  if (typeof raw.title === "string" && raw.title.startsWith(IMG_PREFIX)) {
    return {
      ...raw,
      title: "",
      image_url: raw.title.slice(IMG_PREFIX.length),
    };
  }
  return { ...raw, image_url: null };
}

function encodePostTitle(title: string, imageUrl?: string | null): string {
  if (imageUrl && imageUrl.trim()) {
    return `${IMG_PREFIX}${imageUrl.trim()}`;
  }
  return title;
}

export function parseThreadReadReceipts(raw?: string | null): {
  initiatorReadMs: number;
  recipientReadMs: number;
} {
  if (typeof raw === "string" && raw.startsWith("READ:")) {
    const parts = raw.split(":");
    const initMs = Number(parts[1]) || 0;
    const recipMs = Number(parts[2]) || 0;
    return { initiatorReadMs: initMs, recipientReadMs: recipMs };
  }
  return { initiatorReadMs: 0, recipientReadMs: 0 };
}

export function encodeThreadReadReceipts(
  initiatorReadMs: number,
  recipientReadMs: number
): string {
  return `READ:${Math.floor(initiatorReadMs)}:${Math.floor(recipientReadMs)}`;
}

export function toPublicUser(u: UserRecord): PublicUser {
  return {
    id: u.id,
    name: u.name,
    nickname: u.nickname,
    nickname_emoji: u.nickname_emoji,
    nickname_locked: Boolean(u.nickname_locked),
    is_admin: u.is_admin,
    profile_completed: u.profile_completed,
    pin_reset_required: isPinResetRequired(u.pin_hash),
    mbti: u.mbti || "",
    age: u.age || "",
    favorite_pool: u.favorite_pool,
    current_obsession: u.current_obsession,
    goal_2027: u.goal_2027,
    card_theme: u.card_theme,
    created_at: u.created_at,
  };
}

// ============================================================
// Repository Operations
// ============================================================

export const db = {
  // ---------------- USERS ----------------
  async getAllUsers(): Promise<UserRecord[]> {
    if (isSupabaseConfigured()) {
      await ensureSupabaseSeeded();
      const { data, error } = await getSupabase()
        .from("users")
        .select("*")
        .order("name", { ascending: true });
      if (error) throw error;
      return (data || []) as UserRecord[];
    }
    return readLocalStore().users;
  },

  async getUserById(id: string): Promise<UserRecord | null> {
    if (isSupabaseConfigured()) {
      await ensureSupabaseSeeded();
      const { data } = await getSupabase()
        .from("users")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      return (data as UserRecord) || null;
    }
    return readLocalStore().users.find((u) => u.id === id) || null;
  },

  async getUserByName(name: string): Promise<UserRecord | null> {
    if (isSupabaseConfigured()) {
      await ensureSupabaseSeeded();
      const { data } = await getSupabase()
        .from("users")
        .select("*")
        .eq("name", name)
        .maybeSingle();
      return (data as UserRecord) || null;
    }
    return readLocalStore().users.find((u) => u.name === name) || null;
  },

  /**
   * 숨김 테스트 계정을 보장한다(없으면 만든다).
   * ALLOWED_MEMBERS(모임원 명단)에는 넣지 않으므로 명단·투표 대상·롤링페이퍼·마니또
   * 배정 어디에도 나타나지 않고, 로그인 화면으로도 들어올 수 없다(PIN은 임의 해시).
   * 세션은 오직 관리자의 테스트 모드 전환(/api/auth/test-mode)으로만 발급된다.
   */
  async ensureTestUser(): Promise<UserRecord> {
    const existing = await this.getUserByName(TEST_MEMBER_NAME);
    if (existing) {
      // 초기 버전이 무작위 모임원용 닉네임을 잡아 둔 경우가 있어, 실제 모임원이 쓰고 싶어 할
      // 닉네임을 차지하지 않도록 테스트 전용 닉네임으로 바로잡는다(실패해도 전환은 계속).
      if (existing.nickname !== TEST_NICKNAME) {
        try {
          if (isSupabaseConfigured()) {
            const { data } = await getSupabase()
              .from("users")
              .update({ nickname: TEST_NICKNAME, nickname_emoji: TEST_EMOJI })
              .eq("id", existing.id)
              .select("*")
              .single();
            if (data) return data as UserRecord;
          } else {
            const store = readLocalStore();
            const row = store.users.find((u) => u.id === existing.id);
            if (row) {
              row.nickname = TEST_NICKNAME;
              row.nickname_emoji = TEST_EMOJI;
              writeLocalStore(store);
              return row;
            }
          }
        } catch {
          // 닉네임이 겹치면 그대로 둔다 — 테스트 전환이 막히면 안 된다.
        }
      }
      return existing;
    }

    const allUsers = await this.getAllUsers();
    const existingNicknames = new Set(allUsers.map((u) => u.nickname));
    const { nickname, emoji } = existingNicknames.has(TEST_NICKNAME)
      ? pickUniqueNicknameFromList(existingNicknames)
      : { nickname: TEST_NICKNAME, emoji: TEST_EMOJI };
    // 평문 PIN을 두지 않는다 — 아무도 이 계정의 PIN으로 로그인할 수 없어야 한다.
    const pinHash = hashPin(crypto.randomBytes(16).toString("hex"));
    const profile = {
      nickname,
      nickname_emoji: emoji,
      nickname_locked: false,
      is_admin: false,
      profile_completed: true,
      mbti: "ISTP",
      age: "92년생",
      favorite_pool: "자유형",
      current_obsession: "일반 모임원 화면 확인",
      goal_2027: "테스트 모드",
      card_theme: 0,
    };

    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("users")
        .insert({
          name: TEST_MEMBER_NAME,
          pin_hash: pinHash,
          ...profile,
        })
        .select("*")
        .single();
      if (error) {
        // 동시에 두 번 전환해도 한 행만 남도록: 이미 생겼으면 그 행을 쓴다.
        const again = await this.getUserByName(TEST_MEMBER_NAME);
        if (again) return again;
        throw error;
      }
      return data as UserRecord;
    }

    const store = readLocalStore();
    const record: UserRecord = {
      id: crypto.randomUUID(),
      name: TEST_MEMBER_NAME,
      pin_hash: pinHash,
      ...profile,
      created_at: new Date().toISOString(),
    };
    store.users.push(record);
    writeLocalStore(store);
    return record;
  },

  async createUser(name: string, pinHash: string): Promise<UserRecord> {
    const allUsers = await this.getAllUsers();
    const existingNicknames = new Set(allUsers.map((u) => u.nickname));
    const { nickname, emoji } = pickUniqueNicknameFromList(existingNicknames);
    const isAdmin = name === ADMIN_NAME;
    const cardTheme = getMemberThemeIndex(name);

    if (isSupabaseConfigured()) {
      await ensureSupabaseSeeded();
      const { data, error } = await getSupabase()
        .from("users")
        .insert({
          name,
          pin_hash: pinHash,
          nickname,
          nickname_emoji: emoji,
          nickname_locked: false,
          is_admin: isAdmin,
          profile_completed: false,
          mbti: "",
          age: "",
          favorite_pool: "",
          current_obsession: "",
          goal_2027: "",
          card_theme: cardTheme,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as UserRecord;
    }

    const store = readLocalStore();
    const record: UserRecord = {
      id: crypto.randomUUID(),
      name,
      pin_hash: pinHash,
      nickname,
      nickname_emoji: emoji,
      nickname_locked: false,
      is_admin: isAdmin,
      profile_completed: false,
      mbti: "",
      age: "",
      favorite_pool: "",
      current_obsession: "",
      goal_2027: "",
      card_theme: cardTheme,
      created_at: new Date().toISOString(),
    };
    store.users.push(record);
    writeLocalStore(store);
    return record;
  },

  async updateUserProfile(
    userId: string,
    payload: {
      mbti: string;
      age: string;
      favorite_pool: string;
      current_obsession: string;
      goal_2027: string;
      nickname?: string;
      nickname_emoji?: string;
      lockNickname?: boolean;
    }
  ): Promise<UserRecord | null> {
    if (isSupabaseConfigured()) {
      const updates: Record<string, unknown> = {
        mbti: payload.mbti,
        age: payload.age,
        favorite_pool: payload.favorite_pool,
        current_obsession: payload.current_obsession,
        goal_2027: payload.goal_2027,
        profile_completed: true,
      };
      if (payload.nickname) {
        updates.nickname = payload.nickname;
      }
      if (payload.nickname_emoji) {
        updates.nickname_emoji = payload.nickname_emoji;
      }
      if (payload.lockNickname) {
        updates.nickname_locked = true;
      }

      const { data, error } = await getSupabase()
        .from("users")
        .update(updates)
        .eq("id", userId)
        .select("*")
        .single();
      if (error) throw error;

      if (payload.nickname || payload.nickname_emoji) {
        const postUpdates: Record<string, unknown> = {};
        if (payload.nickname) {
          postUpdates.author_nickname = payload.nickname;
        }
        if (payload.nickname_emoji) {
          postUpdates.author_emoji = payload.nickname_emoji;
        }
        await Promise.all([
          getSupabase()
            .from("posts")
            .update(postUpdates)
            .eq("author_id", userId),
          getSupabase()
            .from("comments")
            .update(postUpdates)
            .eq("author_id", userId),
        ]);
      }

      return data as UserRecord;
    }

    const store = readLocalStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user) return null;
    user.mbti = payload.mbti;
    user.age = payload.age;
    user.favorite_pool = payload.favorite_pool;
    user.current_obsession = payload.current_obsession;
    user.goal_2027 = payload.goal_2027;
    user.profile_completed = true;

    if (payload.nickname) {
      user.nickname = payload.nickname;
      for (const p of store.posts) {
        if (p.author_id === userId) p.author_nickname = payload.nickname;
      }
      for (const c of store.comments) {
        if (c.author_id === userId) c.author_nickname = payload.nickname;
      }
      for (const t of store.threads) {
        if (t.initiator_id === userId) t.initiator_nickname = payload.nickname;
      }
    }
    if (payload.nickname_emoji) {
      user.nickname_emoji = payload.nickname_emoji;
      for (const p of store.posts) {
        if (p.author_id === userId) p.author_emoji = payload.nickname_emoji;
      }
      for (const c of store.comments) {
        if (c.author_id === userId) c.author_emoji = payload.nickname_emoji;
      }
    }
    if (payload.lockNickname) {
      user.nickname_locked = true;
    }

    writeLocalStore(store);
    return user;
  },

  async updateUserPin(userId: string, newPinHash: string): Promise<boolean> {
    if (isSupabaseConfigured()) {
      const { error } = await getSupabase()
        .from("users")
        .update({ pin_hash: newPinHash })
        .eq("id", userId);
      return !error;
    }
    const store = readLocalStore();
    const user = store.users.find((u) => u.id === userId);
    if (!user) return false;
    user.pin_hash = newPinHash;
    writeLocalStore(store);
    return true;
  },

  // ---------------- SETTINGS ----------------
  async getExtraFlags(): Promise<{
    rolling_papers_revealed: boolean;
    awards_open: boolean;
    minigames_open: boolean;
    manito_revealed: boolean;
    live_banner_open: boolean;
  }> {
    const defaults = {
      rolling_papers_revealed: false,
      awards_open: false,
      minigames_open: false,
      // 마니또는 기본 비공개 (불참자 확정 후 관리자가 직접 공개)
      manito_revealed: false,
      live_banner_open: false,
    };

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const [{ data: extraRow }, { data: legacyRollingRow }] = await Promise.all([
        sb
          .from("posts")
          .select("content")
          .eq("title", EXTRA_FLAGS_TITLE)
          .limit(1)
          .maybeSingle(),
        sb
          .from("posts")
          .select("content")
          .eq("title", ROLLING_REVEAL_TITLE)
          .limit(1)
          .maybeSingle(),
      ]);

      const legacyRolling =
        (legacyRollingRow as { content?: string } | null)?.content === "true";

      if (extraRow && (extraRow as { content?: string }).content) {
        try {
          const parsed = JSON.parse(
            (extraRow as { content: string }).content
          ) as Partial<typeof defaults>;
          return {
            rolling_papers_revealed:
              typeof parsed.rolling_papers_revealed === "boolean"
                ? parsed.rolling_papers_revealed
                : legacyRolling,
            awards_open: Boolean(parsed.awards_open),
            minigames_open: Boolean(parsed.minigames_open),
            manito_revealed: Boolean(parsed.manito_revealed),
            live_banner_open: Boolean(parsed.live_banner_open),
          };
        } catch {
          // fallback
        }
      }
      return { ...defaults, rolling_papers_revealed: legacyRolling };
    }

    const store = readLocalStore();
    const extraRow = store.posts.find((p) => isExtraFlagsRow(p));
    const legacyRow = store.posts.find((p) => isRollingRevealRow(p));
    const legacyRolling = legacyRow
      ? legacyRow.content === "true"
      : Boolean(store.settings.rolling_papers_revealed);
    if (extraRow?.content) {
      try {
        const parsed = JSON.parse(extraRow.content) as Partial<typeof defaults>;
        return {
          rolling_papers_revealed:
            typeof parsed.rolling_papers_revealed === "boolean"
              ? parsed.rolling_papers_revealed
              : legacyRolling,
          awards_open: Boolean(parsed.awards_open),
          minigames_open: Boolean(parsed.minigames_open),
          manito_revealed: Boolean(parsed.manito_revealed),
          live_banner_open: Boolean(parsed.live_banner_open),
        };
      } catch {
        // fallback
      }
    }
    return {
      rolling_papers_revealed: legacyRolling,
      awards_open: Boolean(store.settings.awards_open),
      minigames_open: Boolean(store.settings.minigames_open),
      manito_revealed: Boolean(store.settings.manito_revealed),
      live_banner_open: Boolean(store.settings.live_banner_open),
    };
  },

  /**
   * 전역 마니또 공개 여부.
   * 기본값은 false(비공개) — 불참자가 확정되기 전까지 멤버에게는 절대 노출하지 않는다.
   */
  async isManitoRevealed(): Promise<boolean> {
    const flags = await this.getExtraFlags();
    return Boolean(flags.manito_revealed);
  },

  async updateExtraFlags(
    adminUserId: string,
    partial: Partial<{
      rolling_papers_revealed: boolean;
      awards_open: boolean;
      minigames_open: boolean;
      manito_revealed: boolean;
      live_banner_open: boolean;
    }>
  ): Promise<{
    rolling_papers_revealed: boolean;
    awards_open: boolean;
    minigames_open: boolean;
    manito_revealed: boolean;
    live_banner_open: boolean;
  }> {
    const current = await this.getExtraFlags();
    const next = { ...current, ...partial };
    const serialized = JSON.stringify(next);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", EXTRA_FLAGS_TITLE)
        .limit(1)
        .maybeSingle();

      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        await sb.from("posts").insert({
          author_id: adminUserId,
          author_nickname: "관리자",
          author_emoji: "🔒",
          title: EXTRA_FLAGS_TITLE,
          content: serialized,
          likes: [],
        });
      }
      return next;
    }

    const store = readLocalStore();
    store.settings.rolling_papers_revealed = next.rolling_papers_revealed;
    store.settings.awards_open = next.awards_open;
    store.settings.minigames_open = next.minigames_open;
    store.settings.manito_revealed = next.manito_revealed;
    store.settings.live_banner_open = next.live_banner_open;
    const existing = store.posts.find((p) => isExtraFlagsRow(p));
    if (existing) {
      existing.content = serialized;
    } else {
      store.posts.push({
        id: crypto.randomUUID(),
        author_id: adminUserId,
        author_nickname: "관리자",
        author_emoji: "🔒",
        title: EXTRA_FLAGS_TITLE,
        content: serialized,
        likes: [],
        created_at: new Date().toISOString(),
      });
    }
    writeLocalStore(store);
    return next;
  },

  // ---------------- CASTING BOARD META (Q7: CASTING CALL) ----------------
  /**
   * 캐스팅 카드별 매칭 정보(매칭 이름·작품명·구분·포스터 이미지).
   * DB 마이그레이션 없이 기존 posts 테이블의 숨김 행(JSON)에 저장한다.
   * 저장된 값이 없으면 빈 객체 — 화면은 실명과 이유만으로도 안전하게 그려진다.
   */
  async getCastingMeta(): Promise<Record<string, CastingMetaEntry>> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", CASTING_META_TITLE)
        .limit(1)
        .maybeSingle();
      return parseCastingMeta((data as { content?: string } | null)?.content);
    }
    const row = readLocalStore().posts.find((p) => isCastingMetaRow(p));
    return parseCastingMeta(row?.content);
  },

  /** 카드 키별로 넘겨받은 값만 갈아끼운다 (빈 값이면 해당 카드의 매칭 정보를 지운다). */
  async updateCastingMeta(
    adminUserId: string,
    entries: Record<string, CastingMetaEntry>
  ): Promise<Record<string, CastingMetaEntry>> {
    const current = await this.getCastingMeta();
    const next: Record<string, CastingMetaEntry> = { ...current };
    for (const [key, entry] of Object.entries(entries || {})) {
      if (!key || key.length > 120) continue;
      const cleaned = cleanCastingMeta(entry || {});
      if (Object.keys(cleaned).length > 0) {
        next[key] = cleaned;
      } else {
        delete next[key];
      }
    }
    const serialized = JSON.stringify(next);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", CASTING_META_TITLE)
        .limit(1)
        .maybeSingle();
      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        await sb.from("posts").insert({
          author_id: adminUserId,
          author_nickname: "관리자",
          author_emoji: "🔒",
          title: CASTING_META_TITLE,
          content: serialized,
          likes: [],
        });
      }
      return next;
    }

    const store = readLocalStore();
    const existing = store.posts.find((p) => isCastingMetaRow(p));
    if (existing) {
      existing.content = serialized;
    } else {
      store.posts.push({
        id: crypto.randomUUID(),
        author_id: adminUserId,
        author_nickname: "관리자",
        author_emoji: "🔒",
        title: CASTING_META_TITLE,
        content: serialized,
        likes: [],
        created_at: new Date().toISOString(),
      });
    }
    writeLocalStore(store);
    return next;
  },

  // ---------------- STANDINGS SUMMARIES (종합 순위 한 줄 총평) ----------------
  /**
   * 종합 최종 순위 한 줄 총평. posts 테이블의 숨김 행(JSON)에 보관한다.
   * 행이 없으면 빈 값 — 화면은 코드의 13명 기본 총평으로 바로 그려진다.
   */
  async getStandingsSummaries(): Promise<{
    summaries: Record<string, string>;
    meta: StandingsSummaryMeta | null;
  }> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", STANDINGS_SUMMARIES_TITLE)
        .limit(1)
        .maybeSingle();
      return parseStandingsSummaries((data as { content?: string } | null)?.content);
    }
    const row = readLocalStore().posts.find((p) => isStandingsSummariesRow(p));
    return parseStandingsSummaries(row?.content);
  },

  /** 넘겨받은 이름의 총평만 갈아끼우고, 코멘트 스냅샷·갱신 시각을 함께 남긴다. */
  async updateStandingsSummaries(
    adminUserId: string,
    entries: {
      summaries?: Record<string, string>;
      commentCount?: number;
      commentCountByMember?: Record<string, number>;
      source?: string;
    }
  ): Promise<{ summaries: Record<string, string>; meta: StandingsSummaryMeta | null }> {
    const current = await this.getStandingsSummaries();
    const nextSummaries: Record<string, string> = { ...current.summaries };
    for (const [name, text] of Object.entries(entries.summaries || {})) {
      const cleaned = String(text || "").replace(/\s+/g, " ").trim().slice(0, 120);
      if (!name || !cleaned) continue;
      nextSummaries[name] = cleaned;
    }

    const now = new Date().toISOString();
    const payload = {
      version: 1,
      updatedAt: now,
      source: (entries.source || "manual").slice(0, 40),
      commentCount:
        typeof entries.commentCount === "number" && entries.commentCount >= 0
          ? Math.floor(entries.commentCount)
          : current.meta?.commentCount || 0,
      commentCountByMember:
        entries.commentCountByMember || current.meta?.commentCountByMember || {},
      summaries: nextSummaries,
    };
    const serialized = JSON.stringify(payload);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", STANDINGS_SUMMARIES_TITLE)
        .limit(1)
        .maybeSingle();
      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        await sb.from("posts").insert({
          author_id: adminUserId,
          author_nickname: "관리자",
          author_emoji: "🔒",
          title: STANDINGS_SUMMARIES_TITLE,
          content: serialized,
          likes: [],
        });
      }
      return parseStandingsSummaries(serialized);
    }

    const store = readLocalStore();
    const existing = store.posts.find((p) => isStandingsSummariesRow(p));
    if (existing) {
      existing.content = serialized;
    } else {
      store.posts.push({
        id: crypto.randomUUID(),
        author_id: adminUserId,
        author_nickname: "관리자",
        author_emoji: "🔒",
        title: STANDINGS_SUMMARIES_TITLE,
        content: serialized,
        likes: [],
        created_at: now,
      });
    }
    writeLocalStore(store);
    return parseStandingsSummaries(serialized);
  },

  // ---------------- LIVE STAGE SYNC STATE (실시간 모바일 발표 동기화) ----------------
  async getLiveStageState(demo = false): Promise<LiveStageState> {
    const targetTitle = demo ? LIVE_STAGE_DEMO_TITLE : LIVE_STAGE_TITLE;
    const parse = (raw?: string | null): LiveStageState => {
      if (!raw) return { ...DEFAULT_LIVE_STAGE_STATE };
      try {
        const parsed = JSON.parse(raw) as Partial<LiveStageState>;
        return {
          isLive: Boolean(parsed.isLive),
          slideIndex:
            typeof parsed.slideIndex === "number" &&
            Number.isFinite(parsed.slideIndex)
              ? Math.trunc(parsed.slideIndex)
              : -1,
          stepIndex:
            typeof parsed.stepIndex === "number" &&
            Number.isFinite(parsed.stepIndex) &&
            parsed.stepIndex >= 0
              ? Math.trunc(parsed.stepIndex)
              : 0,
          zoomedCastingKey:
            typeof parsed.zoomedCastingKey === "string" &&
            parsed.zoomedCastingKey.trim()
              ? parsed.zoomedCastingKey.trim().slice(0, 120)
              : null,
          confettiSeq:
            typeof parsed.confettiSeq === "number" &&
            Number.isFinite(parsed.confettiSeq) &&
            parsed.confettiSeq >= 0
              ? Math.trunc(parsed.confettiSeq)
              : 0,
          updatedAt:
            typeof parsed.updatedAt === "string" ? parsed.updatedAt : "",
          updatedBy:
            typeof parsed.updatedBy === "string" ? parsed.updatedBy : "",
        };
      } catch {
        return { ...DEFAULT_LIVE_STAGE_STATE };
      }
    };

    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", targetTitle)
        .limit(1)
        .maybeSingle();
      return parse((data as { content?: string } | null)?.content);
    }
    const row = readLocalStore().posts.find((p) => p.title === targetTitle);
    return parse(row?.content);
  },

  async updateLiveStageState(
    controllerUserId: string,
    controllerName: string,
    patch: Partial<LiveStageState>,
    demo = false
  ): Promise<LiveStageState> {
    const targetTitle = demo ? LIVE_STAGE_DEMO_TITLE : LIVE_STAGE_TITLE;
    const current = await this.getLiveStageState(demo);
    const now = new Date().toISOString();
    const next: LiveStageState = {
      isLive:
        typeof patch.isLive === "boolean" ? patch.isLive : current.isLive,
      slideIndex:
        typeof patch.slideIndex === "number" && Number.isFinite(patch.slideIndex)
          ? Math.trunc(patch.slideIndex)
          : current.slideIndex,
      stepIndex:
        typeof patch.stepIndex === "number" &&
        Number.isFinite(patch.stepIndex) &&
        patch.stepIndex >= 0
          ? Math.trunc(patch.stepIndex)
          : current.stepIndex,
      zoomedCastingKey:
        patch.zoomedCastingKey !== undefined
          ? typeof patch.zoomedCastingKey === "string" &&
            patch.zoomedCastingKey.trim()
            ? patch.zoomedCastingKey.trim().slice(0, 120)
            : null
          : current.zoomedCastingKey,
      confettiSeq:
        typeof patch.confettiSeq === "number" &&
        Number.isFinite(patch.confettiSeq) &&
        patch.confettiSeq >= 0
          ? Math.trunc(patch.confettiSeq)
          : current.confettiSeq,
      updatedAt: now,
      updatedBy: controllerName,
    };
    const serialized = JSON.stringify(next);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", targetTitle)
        .limit(1)
        .maybeSingle();
      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        await sb.from("posts").insert({
          author_id: controllerUserId,
          author_nickname: "관리자",
          author_emoji: "📡",
          title: targetTitle,
          content: serialized,
          likes: [],
        });
      }
      return next;
    }

    const store = readLocalStore();
    const existing = store.posts.find((p) => p.title === targetTitle);
    if (existing) {
      existing.content = serialized;
    } else {
      store.posts.push({
        id: crypto.randomUUID(),
        author_id: controllerUserId,
        author_nickname: "관리자",
        author_emoji: "📡",
        title: targetTitle,
        content: serialized,
        likes: [],
        created_at: now,
      });
    }
    writeLocalStore(store);
    return next;
  },

  // ---------------- LIVE STAGE CHAT & HEART REACTIONS ----------------
  async getLiveFeed(demo = false): Promise<{
    messages: {
      id: string;
      sender: string;
      emoji: string;
      text: string;
      createdAt: string;
    }[];
    heartCount: number;
  }> {
    const targetTitle = demo ? LIVE_CHAT_DEMO_TITLE : LIVE_CHAT_TITLE;
    const parse = (raw?: string | null) => {
      if (!raw) return { messages: [], heartCount: 0 };
      try {
        const parsed = JSON.parse(raw) as {
          messages?: {
            id: string;
            sender: string;
            emoji: string;
            text: string;
            createdAt: string;
          }[];
          heartCount?: number;
        };
        return {
          messages: Array.isArray(parsed.messages)
            ? parsed.messages.slice(-30)
            : [],
          heartCount:
            typeof parsed.heartCount === "number" &&
            Number.isFinite(parsed.heartCount) &&
            parsed.heartCount >= 0
              ? Math.trunc(parsed.heartCount)
              : 0,
        };
      } catch {
        return { messages: [], heartCount: 0 };
      }
    };

    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", targetTitle)
        .limit(1)
        .maybeSingle();
      return parse((data as { content?: string } | null)?.content);
    }
    const row = readLocalStore().posts.find((p) => p.title === targetTitle);
    return parse(row?.content);
  },

  async appendLiveFeed(
    input: {
      authorId?: string;
      message?: { sender: string; emoji: string; text: string };
      addHearts?: number;
    },
    demo = false
  ): Promise<{
    messages: {
      id: string;
      sender: string;
      emoji: string;
      text: string;
      createdAt: string;
    }[];
    heartCount: number;
  }> {
    const targetTitle = demo ? LIVE_CHAT_DEMO_TITLE : LIVE_CHAT_TITLE;
    const current = await this.getLiveFeed(demo);
    const now = new Date().toISOString();

    const messages = current.messages.slice();
    if (input.message && input.message.text.trim()) {
      messages.push({
        id: crypto.randomUUID().slice(0, 8),
        sender: input.message.sender.slice(0, 24),
        emoji: input.message.emoji.slice(0, 4) || "🫧",
        text: input.message.text.trim().slice(0, 80),
        createdAt: now,
      });
    }
    const trimmedMessages = messages.slice(-30);
    const delta =
      typeof input.addHearts === "number" && Number.isFinite(input.addHearts)
        ? Math.max(0, Math.min(25, Math.trunc(input.addHearts)))
        : 0;
    const next = {
      messages: trimmedMessages,
      heartCount: current.heartCount + delta,
    };
    const serialized = JSON.stringify(next);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", targetTitle)
        .limit(1)
        .maybeSingle();
      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        let fallbackAuthor = input.authorId;
        if (!fallbackAuthor) {
          const { data: anyUser } = await sb
            .from("users")
            .select("id")
            .limit(1)
            .maybeSingle();
          fallbackAuthor = (anyUser as { id?: string } | null)?.id;
        }
        if (fallbackAuthor) {
          await sb.from("posts").insert({
            author_id: fallbackAuthor,
            author_nickname: "라이브",
            author_emoji: "❤️",
            title: targetTitle,
            content: serialized,
            likes: [],
          });
        }
      }
      return next;
    }

    const store = readLocalStore();
    const existing = store.posts.find((p) => p.title === targetTitle);
    if (existing) {
      existing.content = serialized;
    } else {
      store.posts.push({
        id: crypto.randomUUID(),
        author_id: input.authorId || "live-system",
        author_nickname: "라이브",
        author_emoji: "❤️",
        title: targetTitle,
        content: serialized,
        likes: [],
        created_at: now,
      });
    }
    writeLocalStore(store);
    return next;
  },

  async clearLiveFeed(demo = false): Promise<void> {
    const targetTitle = demo ? LIVE_CHAT_DEMO_TITLE : LIVE_CHAT_TITLE;
    const serialized = JSON.stringify({ messages: [], heartCount: 0 });
    if (isSupabaseConfigured()) {
      await getSupabase()
        .from("posts")
        .update({ content: serialized })
        .eq("title", targetTitle);
      return;
    }
    const store = readLocalStore();
    const existing = store.posts.find((p) => p.title === targetTitle);
    if (existing) {
      existing.content = serialized;
      writeLocalStore(store);
    }
  },

  /** 실시간 라이브 입장 인원 집계 (최근 15초 내 하트비트 보낸 기기 수, 이름은 저장하지 않음) */
  async touchLivePresence(
    cid: string | null,
    shouldWrite: boolean,
    demo = false
  ): Promise<number> {
    const targetTitle = demo ? LIVE_PRESENCE_DEMO_TITLE : LIVE_PRESENCE_TITLE;
    const now = Date.now();
    const cutoff = now - 15_000;

    // 이전 버전이 { ts, name } 객체로 저장한 값도 기기 수만 세어 호환 처리한다.
    const parseMap = (raw?: string | null): Record<string, number> => {
      if (!raw) return {};
      try {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        const out: Record<string, number> = {};
        for (const [k, v] of Object.entries(parsed || {})) {
          if (typeof v === "number" && v >= cutoff) {
            out[k] = v;
          } else if (
            v &&
            typeof v === "object" &&
            typeof (v as { ts?: unknown }).ts === "number" &&
            (v as { ts: number }).ts >= cutoff
          ) {
            out[k] = (v as { ts: number }).ts;
          }
        }
        return out;
      } catch {
        return {};
      }
    };

    const cleanCid =
      cid && /^[a-zA-Z0-9_-]{4,36}$/.test(cid) ? cid : null;

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id, content")
        .eq("title", targetTitle)
        .limit(1)
        .maybeSingle();

      const map = parseMap(
        (existing as { content?: string } | null)?.content
      );
      if (cleanCid && shouldWrite) {
        map[cleanCid] = now;
        const serialized = JSON.stringify(map);
        if (existing && (existing as { id: string }).id) {
          await sb
            .from("posts")
            .update({ content: serialized })
            .eq("id", (existing as { id: string }).id);
        } else {
          const { data: anyUser } = await sb
            .from("users")
            .select("id")
            .limit(1)
            .maybeSingle();
          const authorId = (anyUser as { id?: string } | null)?.id;
          if (authorId) {
            await sb.from("posts").insert({
              author_id: authorId,
              author_nickname: "라이브",
              author_emoji: "👁️",
              title: targetTitle,
              content: serialized,
              likes: [],
            });
          }
        }
      } else if (cleanCid && !map[cleanCid]) {
        map[cleanCid] = now;
      }
      return Object.keys(map).length;
    }

    const store = readLocalStore();
    const existing = store.posts.find((p) => p.title === targetTitle);
    const map = parseMap(existing?.content);
    if (cleanCid && shouldWrite) {
      map[cleanCid] = now;
      const serialized = JSON.stringify(map);
      if (existing) {
        existing.content = serialized;
      } else {
        store.posts.push({
          id: crypto.randomUUID(),
          author_id: "live-system",
          author_nickname: "라이브",
          author_emoji: "👁️",
          title: targetTitle,
          content: serialized,
          likes: [],
          created_at: new Date().toISOString(),
        });
      }
      writeLocalStore(store);
    } else if (cleanCid && !map[cleanCid]) {
      map[cleanCid] = now;
    }
    return Object.keys(map).length;
  },

  // ---------------- ADMIN NOTICES (운영진 공지) ----------------
  /**
   * 관리자가 올리는 모임원 공지. DB 마이그레이션 없이 posts 테이블의 숨김 행(JSON)에
   * 보관하고, 게시판·관리자 글 목록에서는 isSpecialBoardRow로 걸러 낸다.
   */
  async getNotices(): Promise<AdminNotice[]> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", ADMIN_NOTICES_TITLE)
        .limit(1)
        .maybeSingle();
      return parseAdminNotices((data as { content?: string } | null)?.content);
    }
    const row = readLocalStore().posts.find((p) => isAdminNoticesRow(p));
    return parseAdminNotices(row?.content);
  },

  async createNotice(
    adminUserId: string,
    payload: { title?: string; content: string }
  ): Promise<AdminNotice> {
    const title = (payload.title || "").trim().slice(0, NOTICE_TITLE_MAX);
    const content = (payload.content || "").trim().slice(0, NOTICE_CONTENT_MAX);
    if (!content) throw new Error("EMPTY_NOTICE");
    const notice: AdminNotice = {
      id: crypto.randomUUID(),
      title,
      content,
      created_at: new Date().toISOString(),
    };
    const current = await this.getNotices();
    await this.writeNotices(adminUserId, [notice, ...current].slice(0, NOTICE_LIMIT));
    return notice;
  },

  /** 공지 하나를 지운다. 지워졌으면 true. */
  async deleteNotice(adminUserId: string, noticeId: string): Promise<boolean> {
    if (!noticeId) return false;
    const current = await this.getNotices();
    const next = current.filter((n) => n.id !== noticeId);
    if (next.length === current.length) return false;
    await this.writeNotices(adminUserId, next);
    return true;
  },

  async writeNotices(adminUserId: string, notices: AdminNotice[]): Promise<void> {
    const serialized = JSON.stringify(notices);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", ADMIN_NOTICES_TITLE)
        .limit(1)
        .maybeSingle();
      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        await sb.from("posts").insert({
          author_id: adminUserId,
          author_nickname: "관리자",
          author_emoji: "📢",
          title: ADMIN_NOTICES_TITLE,
          content: serialized,
          likes: [],
        });
      }
      return;
    }

    const store = readLocalStore();
    const existing = store.posts.find((p) => isAdminNoticesRow(p));
    if (existing) {
      existing.content = serialized;
    } else {
      store.posts.push({
        id: crypto.randomUUID(),
        author_id: adminUserId,
        author_nickname: "관리자",
        author_emoji: "📢",
        title: ADMIN_NOTICES_TITLE,
        content: serialized,
        likes: [],
        created_at: new Date().toISOString(),
      });
    }
    writeLocalStore(store);
  },

  // ---------------- BUG REPORTS (모임원 오류 신고 → 관리자) ----------------
  /**
   * 모임원이 홈의 `앱 오류 신고` 카드로 남긴 신고. 운영진 공지와 같은 방식으로
   * posts 테이블의 숨김 단일 행(`__BUG_REPORTS__`, JSON 배열)에 쌓고,
   * isSpecialBoardRow로 게시판·관리자 글 목록에서는 걸러 낸다.
   * 이 목록은 관리자(김민재)에게만 보낸다.
   */
  async getBugReports(): Promise<BugReport[]> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", BUG_REPORTS_TITLE)
        .limit(1)
        .maybeSingle();
      return parseBugReports((data as { content?: string } | null)?.content);
    }
    const row = readLocalStore().posts.find((p) => isBugReportsRow(p));
    return parseBugReports(row?.content);
  },

  async createBugReport(payload: {
    reporter_id: string;
    reporter_name: string;
    reporter_nickname: string;
    screen: string;
    content: string;
  }): Promise<BugReport> {
    const content = (payload.content || "").trim().slice(0, BUG_REPORT_CONTENT_MAX);
    if (!content) throw new Error("EMPTY_BUG_REPORT");
    const report: BugReport = {
      id: crypto.randomUUID(),
      screen: (payload.screen || "기타").trim().slice(0, 20),
      content,
      reporter_name: payload.reporter_name,
      reporter_nickname: payload.reporter_nickname,
      status: "open",
      created_at: new Date().toISOString(),
    };
    const current = await this.getBugReports();
    await this.writeBugReports(payload.reporter_id, [report, ...current].slice(0, BUG_REPORTS_LIMIT));
    return report;
  },

  /** 신고 하나의 처리 상태를 바꾼다 (해결 완료 ↔ 다시 열기). */
  async setBugReportStatus(id: string, status: BugReportStatus): Promise<BugReport | null> {
    if (!id) return null;
    const current = await this.getBugReports();
    const target = current.find((r) => r.id === id);
    if (!target || target.status === status) return target ?? null;
    const next = current.map((r) => (r.id === id ? { ...r, status } : r));
    const authorId = await this.getBugReportsAuthorId();
    await this.writeBugReports(authorId, next);
    return next.find((r) => r.id === id) ?? null;
  },

  /** 신고 하나를 지운다. 지워졌으면 true. */
  async deleteBugReport(id: string): Promise<boolean> {
    if (!id) return false;
    const current = await this.getBugReports();
    const next = current.filter((r) => r.id !== id);
    if (next.length === current.length) return false;
    const authorId = await this.getBugReportsAuthorId();
    await this.writeBugReports(authorId, next);
    return true;
  },

  /** 숨김 행을 이미 갖고 있으면 그 행의 작성자, 없으면 관리자 계정 id. */
  async getBugReportsAuthorId(): Promise<string> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("author_id")
        .eq("title", BUG_REPORTS_TITLE)
        .limit(1)
        .maybeSingle();
      const existingId = (data as { author_id?: string } | null)?.author_id;
      if (existingId) return existingId;
    } else {
      const row = readLocalStore().posts.find((p) => isBugReportsRow(p));
      if (row?.author_id) return row.author_id;
    }
    const admin = await this.getUserByName(ADMIN_NAME);
    return admin?.id ?? "system";
  },

  async writeBugReports(reporterId: string, reports: BugReport[]): Promise<void> {
    const serialized = JSON.stringify(reports);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", BUG_REPORTS_TITLE)
        .limit(1)
        .maybeSingle();
      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        await sb.from("posts").insert({
          author_id: reporterId,
          author_nickname: "관리자",
          author_emoji: "🐞",
          title: BUG_REPORTS_TITLE,
          content: serialized,
          likes: [],
        });
      }
      return;
    }

    const store = readLocalStore();
    const existing = store.posts.find((p) => isBugReportsRow(p));
    if (existing) {
      existing.content = serialized;
    } else {
      store.posts.push({
        id: crypto.randomUUID(),
        author_id: reporterId,
        author_nickname: "관리자",
        author_emoji: "🐞",
        title: BUG_REPORTS_TITLE,
        content: serialized,
        likes: [],
        created_at: new Date().toISOString(),
      });
    }
    writeLocalStore(store);
  },

  async getSettings(): Promise<AppSettings> {
    if (isSupabaseConfigured()) {
      await ensureSupabaseSeeded();
      const [{ data }, extraFlags] = await Promise.all([
        getSupabase()
          .from("app_settings")
          .select("*")
          .eq("id", 1)
          .maybeSingle(),
        this.getExtraFlags(),
      ]);
      if (data) {
        return {
          voting_closed: Boolean(data.voting_closed),
          results_revealed: Boolean(data.results_revealed),
          ...extraFlags,
          updated_at: data.updated_at,
        };
      }
      return {
        voting_closed: false,
        results_revealed: false,
        ...extraFlags,
        updated_at: new Date().toISOString(),
      };
    }
    const store = readLocalStore();
    const extraFlags = await this.getExtraFlags();
    return {
      ...store.settings,
      ...extraFlags,
    };
  },

  async updateSettings(
    partial: Partial<Pick<AppSettings, "voting_closed" | "results_revealed">>
  ): Promise<AppSettings> {
    const now = new Date().toISOString();
    if (isSupabaseConfigured()) {
      await ensureSupabaseSeeded();
      const [{ data, error }, extraFlags] = await Promise.all([
        getSupabase()
          .from("app_settings")
          .update({ ...partial, updated_at: now })
          .eq("id", 1)
          .select("*")
          .single(),
        this.getExtraFlags(),
      ]);
      if (error) throw error;
      return {
        voting_closed: Boolean(data.voting_closed),
        results_revealed: Boolean(data.results_revealed),
        ...extraFlags,
        updated_at: data.updated_at,
      };
    }
    const store = readLocalStore();
    const extraFlags = await this.getExtraFlags();
    store.settings = {
      ...store.settings,
      ...partial,
      ...extraFlags,
      updated_at: now,
    };
    writeLocalStore(store);
    return store.settings;
  },

  // ---------------- QUESTIONS ----------------
  async getQuestions(): Promise<QuestionRecord[]> {
    if (isSupabaseConfigured()) {
      await ensureSupabaseSeeded();
      const { data, error } = await getSupabase()
        .from("questions")
        .select("*")
        .order("order_index", { ascending: true });
      if (error) throw error;
      return (data || []) as QuestionRecord[];
    }
    return [...readLocalStore().questions].sort((a, b) => a.order_index - b.order_index);
  },

  async addQuestion(payload: {
    text: string;
    tag: string;
    question_type: QuestionType;
    placeholder: string;
    theme_index?: number;
  }): Promise<QuestionRecord> {
    const existing = await this.getQuestions();
    const nextOrder = existing.length > 0 ? Math.max(...existing.map((q) => q.order_index)) + 1 : 1;
    const themeIndex = payload.theme_index ?? nextOrder % 8;

    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("questions")
        .insert({
          order_index: nextOrder,
          text: payload.text,
          tag: payload.tag || "SPECIAL AWARD",
          question_type: payload.question_type,
          placeholder: payload.placeholder || "간단한 설명을 적어주세요!",
          theme_index: themeIndex,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as QuestionRecord;
    }

    const store = readLocalStore();
    const q: QuestionRecord = {
      id: crypto.randomUUID(),
      order_index: nextOrder,
      text: payload.text,
      tag: payload.tag || "SPECIAL AWARD",
      question_type: payload.question_type,
      placeholder: payload.placeholder || "간단한 설명을 적어주세요!",
      theme_index: themeIndex,
    };
    store.questions.push(q);
    writeLocalStore(store);
    return q;
  },

  async updateQuestion(
    id: string,
    payload: Partial<Pick<QuestionRecord, "text" | "tag" | "placeholder" | "question_type">>
  ): Promise<QuestionRecord | null> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("questions")
        .update(payload)
        .eq("id", id)
        .select("*")
        .single();
      if (error) return null;
      return data as QuestionRecord;
    }
    const store = readLocalStore();
    const q = store.questions.find((item) => item.id === id);
    if (!q) return null;
    Object.assign(q, payload);
    writeLocalStore(store);
    return q;
  },

  async deleteQuestion(id: string): Promise<boolean> {
    if (isSupabaseConfigured()) {
      const { error } = await getSupabase().from("questions").delete().eq("id", id);
      return !error;
    }
    const store = readLocalStore();
    store.questions = store.questions.filter((q) => q.id !== id);
    store.votes = store.votes.filter((v) => v.question_id !== id);
    writeLocalStore(store);
    return true;
  },

  // ---------------- VOTES ----------------
  async getAllVotes(): Promise<VoteRecord[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase().from("votes").select("*");
      if (error) throw error;
      return (data || []) as VoteRecord[];
    }
    return readLocalStore().votes;
  },

  async getVotesByUser(voterId: string): Promise<VoteRecord[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("votes")
        .select("*")
        .eq("voter_id", voterId);
      if (error) throw error;
      return (data || []) as VoteRecord[];
    }
    return readLocalStore().votes.filter((v) => v.voter_id === voterId);
  },

  async upsertVote(payload: {
    question_id: string;
    voter_id: string;
    target_name: string | null;
    reason: string;
  }): Promise<VoteRecord> {
    const now = new Date().toISOString();
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("votes")
        .upsert(
          {
            question_id: payload.question_id,
            voter_id: payload.voter_id,
            target_name: payload.target_name,
            reason: payload.reason,
            updated_at: now,
          },
          { onConflict: "question_id,voter_id" }
        )
        .select("*")
        .single();
      if (error) throw error;
      return data as VoteRecord;
    }

    const store = readLocalStore();
    const existing = store.votes.find(
      (v) => v.question_id === payload.question_id && v.voter_id === payload.voter_id
    );
    if (existing) {
      existing.target_name = payload.target_name;
      existing.reason = payload.reason;
      existing.updated_at = now;
      writeLocalStore(store);
      return existing;
    }
    const created: VoteRecord = {
      id: crypto.randomUUID(),
      question_id: payload.question_id,
      voter_id: payload.voter_id,
      target_name: payload.target_name,
      reason: payload.reason,
      updated_at: now,
    };
    store.votes.push(created);
    writeLocalStore(store);
    return created;
  },

  async computeResults(): Promise<QuestionResult[]> {
    const [questions, votes] = await Promise.all([
      this.getQuestions(),
      this.getAllVotes(),
    ]);

    // 캐스팅 질문이 있을 때만 매칭 정보(이름·작품·이미지)를 한 번 읽어 온다.
    let castingMeta: Record<string, CastingMetaEntry> | null = null;
    const loadCastingMeta = async () => {
      if (!castingMeta) castingMeta = await this.getCastingMeta();
      return castingMeta;
    };

    return Promise.all(
      questions.map(async (question): Promise<QuestionResult> => {
        const qVotes = votes.filter((v) => v.question_id === question.id);

        if (question.question_type === "free") {
          const freeResponses = qVotes
            .map((v) => v.reason.trim())
            .filter(Boolean);
          return {
            question,
            totalVotes: freeResponses.length,
            rankings: [],
            freeResponses,
          };
        }

        const validVotes = qVotes.filter((v) => v.target_name && v.target_name.trim());
        const map = new Map<string, { count: number; reasons: string[] }>();

        for (const v of validVotes) {
          const target = v.target_name!;
          const entry = map.get(target) || { count: 0, reasons: [] };
          entry.count += 1;
          if (v.reason && v.reason.trim()) {
            entry.reasons.push(v.reason.trim());
          }
          map.set(target, entry);
        }

        const sorted = Array.from(map.entries()).sort((a, b) => {
          if (b[1].count !== a[1].count) return b[1].count - a[1].count;
          return a[0].localeCompare(b[0], "ko");
        });

        const totalVotes = validVotes.length;
        const rankings: RankedCandidate[] = [];
        let currentRank = 1;
        for (let i = 0; i < sorted.length; i++) {
          const [name, info] = sorted[i];
          if (i > 0 && info.count < sorted[i - 1][1].count) {
            currentRank = i + 1;
          }
          rankings.push({
            rank: currentRank,
            name,
            count: info.count,
            percentage: totalVotes > 0 ? Math.round((info.count / totalVotes) * 100) : 0,
            reasons: info.reasons,
            card_theme: getMemberThemeIndex(name),
          });
        }

        // CASTING CALL은 단상 대신 투표 1건당 카드 1장짜리 보드로 보여 준다.
        // 보드는 실명만 쓰고, 투표자(익명) 정보는 어디에도 담지 않는다.
        if (isCastingQuestion(question)) {
          const meta = await loadCastingMeta();
          const votesByTarget = new Map<string, VoteRecord[]>();
          for (const v of validVotes) {
            const target = v.target_name!;
            const list = votesByTarget.get(target) || [];
            list.push(v);
            votesByTarget.set(target, list);
          }

          const castingCards: CastingCard[] = [];
          for (const candidate of rankings) {
            const targetVotes = (votesByTarget.get(candidate.name) || [])
              .slice()
              .sort((a, b) => String(a.id).localeCompare(String(b.id)));
            for (const vote of targetVotes) {
              const key = castingCardKey(candidate.name, String(vote.id));
              const entry = meta[key] || {};
              castingCards.push({
                key,
                targetName: candidate.name,
                reason: (vote.reason || "").trim(),
                matchedName: entry.matchedName || "",
                workTitle: entry.workTitle || "",
                kindLabel: entry.kindLabel || "",
                imageUrl: entry.imageUrl || "",
              });
            }
          }

          return {
            question,
            totalVotes,
            rankings,
            freeResponses: [],
            castingCards,
          };
        }

        return {
          question,
          totalVotes,
          rankings,
          freeResponses: [],
        };
      })
    );
  },

  // ---------------- ANONYMOUS BOARD (POSTS & COMMENTS) ----------------
  async getPosts(): Promise<PostRecord[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return ((data || []) as PostRecord[])
        .filter((row) => !isSpecialBoardRow(row))
        .map(decodePostRecord);
    }
    return [...readLocalStore().posts]
      .filter((row) => !isSpecialBoardRow(row))
      .map(decodePostRecord)
      .sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
  },

  // ---------------- 2027 CLUB BUCKET LIST ----------------
  async getBucketItems(): Promise<
    Array<{
      id: string;
      author_id: string;
      author_nickname: string;
      author_emoji: string;
      category: string;
      content: string;
      likes: string[];
      created_at: string;
    }>
  > {
    let rows: PostRecord[] = [];
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .select("*")
        .like("title", `${BUCKET_PREFIX}%`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      rows = (data || []) as PostRecord[];
    } else {
      rows = readLocalStore().posts.filter((row) => isBucketRow(row));
    }

    return rows
      .map((r) => ({
        id: r.id,
        author_id: r.author_id,
        author_nickname: r.author_nickname,
        author_emoji: r.author_emoji,
        category: r.title.slice(BUCKET_PREFIX.length) || "🏊 수영",
        content: r.content,
        likes: r.likes || [],
        created_at: r.created_at,
      }))
      .sort((a, b) => {
        if (b.likes.length !== a.likes.length) {
          return b.likes.length - a.likes.length;
        }
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
  },

  async createBucketItem(payload: {
    author_id: string;
    author_nickname: string;
    author_emoji: string;
    category: string;
    content: string;
  }) {
    const encodedTitle = `${BUCKET_PREFIX}${payload.category}`;
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .insert({
          author_id: payload.author_id,
          author_nickname: payload.author_nickname,
          author_emoji: payload.author_emoji,
          title: encodedTitle,
          content: payload.content,
          likes: [payload.author_id], // creator automatically upvotes their own idea!
        })
        .select("*")
        .single();
      if (error) throw error;
      const r = data as PostRecord;
      return {
        id: r.id,
        author_id: r.author_id,
        author_nickname: r.author_nickname,
        author_emoji: r.author_emoji,
        category: payload.category,
        content: r.content,
        likes: r.likes || [payload.author_id],
        created_at: r.created_at,
      };
    }

    const store = readLocalStore();
    const row: PostRecord = {
      id: crypto.randomUUID(),
      author_id: payload.author_id,
      author_nickname: payload.author_nickname,
      author_emoji: payload.author_emoji,
      title: encodedTitle,
      content: payload.content,
      likes: [payload.author_id],
      created_at: new Date().toISOString(),
    };
    store.posts.unshift(row);
    writeLocalStore(store);
    return {
      id: row.id,
      author_id: row.author_id,
      author_nickname: row.author_nickname,
      author_emoji: row.author_emoji,
      category: payload.category,
      content: row.content,
      likes: row.likes,
      created_at: row.created_at,
    };
  },

  /** 본인이 제안한 버킷리스트 항목의 내용·카테고리만 바꾼다(좋아요/작성자는 그대로). */
  async updateBucketItem(id: string, payload: { category: string; content: string }) {
    const encodedTitle = `${BUCKET_PREFIX}${payload.category}`;
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .update({ title: encodedTitle, content: payload.content })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      const r = data as PostRecord;
      return {
        category: r.title.slice(BUCKET_PREFIX.length),
        content: r.content,
      };
    }
    const store = readLocalStore();
    const row = store.posts.find((p) => p.id === id);
    if (!row) return null;
    row.title = encodedTitle;
    row.content = payload.content;
    writeLocalStore(store);
    return { category: payload.category, content: payload.content };
  },

  // ---------------- ANONYMOUS CLUB SUGGESTIONS ----------------
  async getSuggestions(): Promise<
    Array<{
      id: string;
      author_id: string;
      category: string;
      content: string;
      likes: string[];
      created_at: string;
    }>
  > {
    let rows: PostRecord[] = [];
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .select("*")
        .like("title", `${SUGGEST_PREFIX}%`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      rows = (data || []) as PostRecord[];
    } else {
      rows = readLocalStore().posts.filter((row) => isSuggestRow(row));
    }

    return rows
      .map((r) => ({
        id: r.id,
        author_id: r.author_id,
        category: r.title.slice(SUGGEST_PREFIX.length) || "💬 기타 건의",
        content: r.content,
        likes: r.likes || [],
        created_at: r.created_at,
      }))
      .sort((a, b) => {
        if (b.likes.length !== a.likes.length) {
          return b.likes.length - a.likes.length;
        }
        return (
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });
  },

  async createSuggestion(payload: {
    author_id: string;
    category: string;
    content: string;
  }) {
    const encodedTitle = `${SUGGEST_PREFIX}${payload.category}`;
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .insert({
          author_id: payload.author_id,
          author_nickname: "익명",
          author_emoji: "💡",
          title: encodedTitle,
          content: payload.content,
          likes: [payload.author_id],
        })
        .select("*")
        .single();
      if (error) throw error;
      const r = data as PostRecord;
      return {
        id: r.id,
        author_id: r.author_id,
        category: payload.category,
        content: r.content,
        likes: r.likes || [payload.author_id],
        created_at: r.created_at,
      };
    }

    const store = readLocalStore();
    const row: PostRecord = {
      id: crypto.randomUUID(),
      author_id: payload.author_id,
      author_nickname: "익명",
      author_emoji: "💡",
      title: encodedTitle,
      content: payload.content,
      likes: [payload.author_id],
      created_at: new Date().toISOString(),
    };
    store.posts.unshift(row);
    writeLocalStore(store);
    return {
      id: row.id,
      author_id: row.author_id,
      category: payload.category,
      content: row.content,
      likes: row.likes,
      created_at: row.created_at,
    };
  },

  /** 본인이 올린 건의의 내용·카테고리만 바꾼다(공감/작성자는 그대로). */
  async updateSuggestion(id: string, payload: { category: string; content: string }) {
    const encodedTitle = `${SUGGEST_PREFIX}${payload.category}`;
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .update({ title: encodedTitle, content: payload.content })
        .eq("id", id)
        .select("*")
        .single();
      if (error) throw error;
      const r = data as PostRecord;
      return {
        category: r.title.slice(SUGGEST_PREFIX.length),
        content: r.content,
      };
    }
    const store = readLocalStore();
    const row = store.posts.find((p) => p.id === id);
    if (!row) return null;
    row.title = encodedTitle;
    row.content = payload.content;
    writeLocalStore(store);
    return { category: payload.category, content: payload.content };
  },

  // ---------------- CUSTOM MINI-GAMES CONFIG ----------------
  async getMiniGameConfig(): Promise<MiniGameConfig> {
    let rawContent: string | null = null;
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", MINIGAME_TITLE)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      rawContent = (data as { content?: string } | null)?.content || null;
    } else {
      const found = readLocalStore().posts.find((p) => isMiniGameRow(p));
      rawContent = found?.content || null;
    }

    if (rawContent) {
      try {
        const parsed = JSON.parse(rawContent) as Partial<MiniGameConfig>;
        return {
          cards: Array.isArray(parsed.cards)
            ? parsed.cards
            : DEFAULT_MINIGAME_CONFIG.cards,
          bombTopics: Array.isArray(parsed.bombTopics)
            ? parsed.bombTopics
            : DEFAULT_MINIGAME_CONFIG.bombTopics,
          customLiarWords: Array.isArray(parsed.customLiarWords)
            ? parsed.customLiarWords
            : DEFAULT_MINIGAME_CONFIG.customLiarWords,
        };
      } catch {
        // fallback to defaults
      }
    }
    return DEFAULT_MINIGAME_CONFIG;
  },

  async saveMiniGameConfig(
    adminUserId: string,
    config: MiniGameConfig
  ): Promise<MiniGameConfig> {
    const serialized = JSON.stringify(config);
    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", MINIGAME_TITLE)
        .limit(1)
        .maybeSingle();

      if (existing && (existing as { id: string }).id) {
        const { error } = await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
        if (error) throw error;
      } else {
        const { error } = await sb.from("posts").insert({
          author_id: adminUserId,
          author_nickname: "관리자",
          author_emoji: "🍻",
          title: MINIGAME_TITLE,
          content: serialized,
          likes: [],
        });
        if (error) throw error;
      }
      return config;
    }

    const store = readLocalStore();
    const existing = store.posts.find((p) => isMiniGameRow(p));
    if (existing) {
      existing.content = serialized;
    } else {
      store.posts.push({
        id: crypto.randomUUID(),
        author_id: adminUserId,
        author_nickname: "관리자",
        author_emoji: "🍻",
        title: MINIGAME_TITLE,
        content: serialized,
        likes: [],
        created_at: new Date().toISOString(),
      });
    }
    writeLocalStore(store);
    return config;
  },

  async getPostById(id: string): Promise<PostRecord | null> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      return data ? decodePostRecord(data as PostRecord) : null;
    }
    const found = readLocalStore().posts.find((p) => p.id === id);
    return found ? decodePostRecord(found) : null;
  },

  async createPost(payload: {
    author_id: string;
    author_nickname: string;
    author_emoji: string;
    title: string;
    content: string;
    image_url?: string | null;
  }): Promise<PostRecord> {
    const encodedTitle = encodePostTitle(payload.title, payload.image_url);
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .insert({
          author_id: payload.author_id,
          author_nickname: payload.author_nickname,
          author_emoji: payload.author_emoji,
          title: encodedTitle,
          content: payload.content,
          likes: [],
        })
        .select("*")
        .single();
      if (error) throw error;
      return decodePostRecord(data as PostRecord);
    }
    const store = readLocalStore();
    const post: PostRecord = {
      id: crypto.randomUUID(),
      author_id: payload.author_id,
      author_nickname: payload.author_nickname,
      author_emoji: payload.author_emoji,
      title: encodedTitle,
      content: payload.content,
      likes: [],
      created_at: new Date().toISOString(),
    };
    store.posts.unshift(post);
    writeLocalStore(store);
    return decodePostRecord(post);
  },

  async togglePostLike(postId: string, userId: string): Promise<PostRecord | null> {
    const post = await this.getPostById(postId);
    if (!post) return null;
    const hasLiked = post.likes.includes(userId);
    const updatedLikes = hasLiked
      ? post.likes.filter((id) => id !== userId)
      : [...post.likes, userId];

    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("posts")
        .update({ likes: updatedLikes })
        .eq("id", postId)
        .select("*")
        .single();
      if (error) return null;
      return data as PostRecord;
    }

    const store = readLocalStore();
    const target = store.posts.find((p) => p.id === postId);
    if (!target) return null;
    target.likes = updatedLikes;
    writeLocalStore(store);
    return target;
  },

  async deletePost(postId: string): Promise<boolean> {
    if (isSupabaseConfigured()) {
      const { error } = await getSupabase().from("posts").delete().eq("id", postId);
      return !error;
    }
    const store = readLocalStore();
    store.posts = store.posts.filter((p) => p.id !== postId);
    store.comments = store.comments.filter((c) => c.post_id !== postId);
    writeLocalStore(store);
    return true;
  },

  async getCommentsForPost(postId: string): Promise<CommentRecord[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("comments")
        .select("*")
        .eq("post_id", postId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as CommentRecord[];
    }
    return readLocalStore()
      .comments.filter((c) => c.post_id === postId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  },

  /** 여러 글의 댓글을 한 번에 읽어 온다(버킷리스트·건의함 목록에 댓글을 붙여 내보낼 때). */
  async getCommentsForPosts(postIds: string[]): Promise<CommentRecord[]> {
    if (postIds.length === 0) return [];
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("comments")
        .select("*")
        .in("post_id", postIds)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as CommentRecord[];
    }
    const ids = new Set(postIds);
    return readLocalStore()
      .comments.filter((c) => ids.has(c.post_id))
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  },

  async getAllComments(): Promise<CommentRecord[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("comments")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as CommentRecord[];
    }
    return readLocalStore().comments;
  },

  async createComment(payload: {
    post_id: string;
    parent_id: string | null;
    author_id: string;
    author_nickname: string;
    author_emoji: string;
    content: string;
  }): Promise<CommentRecord> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("comments")
        .insert({
          post_id: payload.post_id,
          parent_id: payload.parent_id,
          author_id: payload.author_id,
          author_nickname: payload.author_nickname,
          author_emoji: payload.author_emoji,
          content: payload.content,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as CommentRecord;
    }
    const store = readLocalStore();
    const comment: CommentRecord = {
      id: crypto.randomUUID(),
      post_id: payload.post_id,
      parent_id: payload.parent_id,
      author_id: payload.author_id,
      author_nickname: payload.author_nickname,
      author_emoji: payload.author_emoji,
      content: payload.content,
      created_at: new Date().toISOString(),
    };
    store.comments.push(comment);
    writeLocalStore(store);
    return comment;
  },

  async deleteComment(commentId: string): Promise<boolean> {
    if (isSupabaseConfigured()) {
      const { error } = await getSupabase().from("comments").delete().eq("id", commentId);
      return !error;
    }
    const store = readLocalStore();
    store.comments = store.comments.filter(
      (c) => c.id !== commentId && c.parent_id !== commentId
    );
    writeLocalStore(store);
    return true;
  },

  // ---------------- ANONYMOUS MESSAGES (KAKAO-STYLE CHAT) ----------------
  async getThreadsForUser(userId: string, userName: string): Promise<ThreadRecord[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("threads")
        .select("*")
        .or(`initiator_id.eq.${userId},recipient_name.eq.${userName}`)
        .order("last_message_at", { ascending: false });
      if (error) throw error;
      return (data || []) as ThreadRecord[];
    }
    return readLocalStore()
      .threads.filter((t) => t.initiator_id === userId || t.recipient_name === userName)
      .sort(
        (a, b) =>
          new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
      );
  },

  async getThreadById(threadId: string): Promise<ThreadRecord | null> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("threads")
        .select("*")
        .eq("id", threadId)
        .maybeSingle();
      return (data as ThreadRecord) || null;
    }
    return readLocalStore().threads.find((t) => t.id === threadId) || null;
  },

  async getOrCreateThread(payload: {
    initiator_id: string;
    initiator_nickname: string;
    initiator_emoji: string;
    recipient_name: string;
  }): Promise<ThreadRecord> {
    if (isSupabaseConfigured()) {
      const { data: existing } = await getSupabase()
        .from("threads")
        .select("*")
        .eq("initiator_id", payload.initiator_id)
        .eq("recipient_name", payload.recipient_name)
        .maybeSingle();
      if (existing) return existing as ThreadRecord;

      const { data, error } = await getSupabase()
        .from("threads")
        .insert({
          initiator_id: payload.initiator_id,
          initiator_nickname: payload.initiator_nickname,
          initiator_emoji: encodeThreadReadReceipts(Date.now(), 0),
          recipient_name: payload.recipient_name,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as ThreadRecord;
    }

    const store = readLocalStore();
    const existing = store.threads.find(
      (t) =>
        t.initiator_id === payload.initiator_id &&
        t.recipient_name === payload.recipient_name
    );
    if (existing) return existing;

    const now = new Date().toISOString();
    const created: ThreadRecord = {
      id: crypto.randomUUID(),
      initiator_id: payload.initiator_id,
      initiator_nickname: payload.initiator_nickname,
      initiator_emoji: encodeThreadReadReceipts(Date.now(), 0),
      recipient_name: payload.recipient_name,
      last_message_at: now,
      created_at: now,
    };
    store.threads.unshift(created);
    writeLocalStore(store);
    return created;
  },

  async markThreadRead(
    thread: ThreadRecord,
    role: "initiator" | "recipient",
    readMs: number
  ): Promise<void> {
    const current = parseThreadReadReceipts(thread.initiator_emoji);
    const prevRoleMs =
      role === "initiator" ? current.initiatorReadMs : current.recipientReadMs;
    if (readMs <= prevRoleMs) return;

    const nextEncoded = encodeThreadReadReceipts(
      role === "initiator" ? readMs : current.initiatorReadMs,
      role === "recipient" ? readMs : current.recipientReadMs
    );

    if (isSupabaseConfigured()) {
      await getSupabase()
        .from("threads")
        .update({ initiator_emoji: nextEncoded })
        .eq("id", thread.id);
      return;
    }

    const store = readLocalStore();
    const target = store.threads.find((t) => t.id === thread.id);
    if (target) {
      target.initiator_emoji = nextEncoded;
      writeLocalStore(store);
    }
  },

  async getMessagesForThread(threadId: string): Promise<MessageRecord[]> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("messages")
        .select("*")
        .eq("thread_id", threadId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as MessageRecord[];
    }
    return readLocalStore()
      .messages.filter((m) => m.thread_id === threadId)
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  },

  async getAllMessagesForThreads(threadIds: string[]): Promise<MessageRecord[]> {
    if (threadIds.length === 0) return [];
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("messages")
        .select("*")
        .in("thread_id", threadIds)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []) as MessageRecord[];
    }
    const idSet = new Set(threadIds);
    return readLocalStore()
      .messages.filter((m) => idSet.has(m.thread_id))
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
  },

  async createMessage(payload: {
    thread_id: string;
    sender_id: string;
    sender_role: "initiator" | "recipient";
    content: string;
  }): Promise<MessageRecord> {
    const now = new Date().toISOString();
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("messages")
        .insert({
          thread_id: payload.thread_id,
          sender_id: payload.sender_id,
          sender_role: payload.sender_role,
          content: payload.content,
        })
        .select("*")
        .single();
      if (error) throw error;
      await getSupabase()
        .from("threads")
        .update({ last_message_at: now })
        .eq("id", payload.thread_id);
      return data as MessageRecord;
    }

    const store = readLocalStore();
    const message: MessageRecord = {
      id: crypto.randomUUID(),
      thread_id: payload.thread_id,
      sender_id: payload.sender_id,
      sender_role: payload.sender_role,
      content: payload.content,
      created_at: now,
    };
    store.messages.push(message);
    const thread = store.threads.find((t) => t.id === payload.thread_id);
    if (thread) thread.last_message_at = now;
    writeLocalStore(store);
    return message;
  },

  // ---------------- ANONYMOUS ROLLING PAPERS ----------------
  async getRollingPapers(targetName?: string): Promise<RollingPaperRecord[]> {
    if (isSupabaseConfigured()) {
      let query = getSupabase()
        .from("rolling_papers")
        .select("*")
        .order("created_at", { ascending: false });
      if (targetName) {
        query = query.eq("target_name", targetName);
      }
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as RollingPaperRecord[];
    }

    const list = readLocalStore().rolling_papers || [];
    const filtered = targetName
      ? list.filter((p) => p.target_name === targetName)
      : list;
    return [...filtered].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  },

  async createRollingPaper(payload: {
    target_name: string;
    author_id: string;
    content: string;
    color_index: number;
  }): Promise<RollingPaperRecord> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("rolling_papers")
        .insert({
          target_name: payload.target_name,
          author_id: payload.author_id,
          content: payload.content,
          color_index: payload.color_index,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data as RollingPaperRecord;
    }

    const store = readLocalStore();
    if (!store.rolling_papers) store.rolling_papers = [];
    const record: RollingPaperRecord = {
      id: crypto.randomUUID(),
      target_name: payload.target_name,
      author_id: payload.author_id,
      content: payload.content,
      color_index: payload.color_index,
      created_at: new Date().toISOString(),
    };
    store.rolling_papers.unshift(record);
    writeLocalStore(store);
    return record;
  },

  async updateRollingPaper(payload: {
    id: string;
    author_id: string;
    content: string;
    color_index: number;
  }): Promise<RollingPaperRecord | null> {
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("rolling_papers")
        .update({
          content: payload.content,
          color_index: payload.color_index,
        })
        .eq("id", payload.id)
        .eq("author_id", payload.author_id)
        .select("*")
        .single();
      if (error) return null;
      return data as RollingPaperRecord;
    }

    const store = readLocalStore();
    const record = (store.rolling_papers || []).find(
      (p) => p.id === payload.id && p.author_id === payload.author_id
    );
    if (!record) return null;
    record.content = payload.content;
    record.color_index = payload.color_index;
    writeLocalStore(store);
    return record;
  },

  async deleteRollingPaper(id: string): Promise<boolean> {
    if (isSupabaseConfigured()) {
      const { error } = await getSupabase()
        .from("rolling_papers")
        .delete()
        .eq("id", id);
      return !error;
    }
    const store = readLocalStore();
    store.rolling_papers = (store.rolling_papers || []).filter((p) => p.id !== id);
    writeLocalStore(store);
    return true;
  },

  // ---------------- MANITO (ZERO-OVERLAP ATTENDEE CYCLE) ----------------
  async ensureManitoAssignments(): Promise<ManitoAssignmentRecord[]> {
    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing, error } = await sb
        .from("manito_assignments")
        .select("*")
        .order("giver_name", { ascending: true });
      if (error) {
        throw error;
      }
      if (existing && existing.length >= 2) {
        return existing as ManitoAssignmentRecord[];
      }
      await sb.from("manito_assignments").delete().neq("giver_name", "__none__");
      const cycle = generateManitoCycle();
      const { data: inserted, error: insErr } = await sb
        .from("manito_assignments")
        .insert(
          cycle.map((c) => ({
            giver_name: c.giver_name,
            receiver_name: c.receiver_name,
            revealed: false,
          }))
        )
        .select("*");
      if (insErr) throw insErr;
      return (inserted || cycle) as ManitoAssignmentRecord[];
    }

    const store = readLocalStore();
    if (!store.manito_assignments || store.manito_assignments.length < 2) {
      store.manito_assignments = generateManitoCycle();
      writeLocalStore(store);
    }
    return store.manito_assignments;
  },

  async getManitoForMember(giverName: string): Promise<ManitoAssignmentRecord | null> {
    const all = await this.ensureManitoAssignments();
    return all.find((a) => a.giver_name === giverName) || null;
  },

  async revealManitoForMember(giverName: string): Promise<ManitoAssignmentRecord | null> {
    const all = await this.ensureManitoAssignments();
    if (!all.some((a) => a.giver_name === giverName)) {
      return null;
    }
    if (isSupabaseConfigured()) {
      const { data, error } = await getSupabase()
        .from("manito_assignments")
        .update({ revealed: true })
        .eq("giver_name", giverName)
        .select("*")
        .single();
      if (error) throw error;
      return data as ManitoAssignmentRecord;
    }

    const store = readLocalStore();
    const target = (store.manito_assignments || []).find(
      (a) => a.giver_name === giverName
    );
    if (!target) return null;
    target.revealed = true;
    writeLocalStore(store);
    return target;
  },

  async getAllManitoAssignments(): Promise<ManitoAssignmentRecord[]> {
    const all = await this.ensureManitoAssignments();
    return [...all].sort((a, b) => a.giver_name.localeCompare(b.giver_name, "ko"));
  },

  async reshuffleManitoAssignments(
    participants?: string[]
  ): Promise<ManitoAssignmentRecord[]> {
    let targetPool = participants;
    if (!targetPool) {
      // Preserve currently attending pool if already configured, else use default 12
      try {
        const current = await this.getAllManitoAssignments();
        if (current.length >= 2) {
          targetPool = current.map((a) => a.giver_name);
        }
      } catch {
        // fallback to default
      }
    }

    const cycle = generateManitoCycle(targetPool);
    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      await sb.from("manito_assignments").delete().neq("giver_name", "__none__");
      const { data, error } = await sb
        .from("manito_assignments")
        .insert(
          cycle.map((c) => ({
            giver_name: c.giver_name,
            receiver_name: c.receiver_name,
            revealed: false,
          }))
        )
        .select("*");
      if (error) throw error;
      return (data || cycle) as ManitoAssignmentRecord[];
    }
    const store = readLocalStore();
    store.manito_assignments = cycle;
    writeLocalStore(store);
    return cycle;
  },

  /**
   * Smart Minimal-Change Manito Pool Update (Cycle Surgery):
   * - Removing B from (A -> B -> C) simply links (A -> C): ONLY A changes!
   * - Adding X splices (A -> X -> B), preferring an already-changed A or an unrevealed A:
   *   at most 1 existing member changes (or 0 among people who already viewed theirs)!
   */
  async updateManitoParticipantsSmart(nextParticipants: string[]): Promise<{
    assignments: ManitoAssignmentRecord[];
    changedExisting: string[];
    addedMembers: string[];
    removedMembers: string[];
  }> {
    const current = await this.getAllManitoAssignments();
    const currentSet = new Set(current.map((a) => a.giver_name));
    const nextSet = new Set(nextParticipants);

    const removedMembers = current
      .map((a) => a.giver_name)
      .filter((n) => !nextSet.has(n));
    const addedMembers = nextParticipants.filter((n) => !currentSet.has(n));

    if (removedMembers.length === 0 && addedMembers.length === 0) {
      return {
        assignments: current,
        changedExisting: [],
        addedMembers: [],
        removedMembers: [],
      };
    }

    const originalNextOf = new Map<string, string>();
    const nextOf = new Map<string, string>();
    const revealedOf = new Map<string, boolean>();
    for (const row of current) {
      originalNextOf.set(row.giver_name, row.receiver_name);
      nextOf.set(row.giver_name, row.receiver_name);
      revealedOf.set(row.giver_name, row.revealed);
    }

    const alreadyTouched = new Set<string>();
    let fallbackToFresh = false;

    // 1. Remove dropouts: stitch predecessor -> successor
    for (const rem of removedMembers) {
      const successor = nextOf.get(rem);
      let predecessor: string | null = null;
      for (const [g, r] of nextOf.entries()) {
        if (r === rem) {
          predecessor = g;
          break;
        }
      }
      nextOf.delete(rem);
      revealedOf.delete(rem);

      if (!predecessor || !successor || predecessor === successor) {
        // Pool collapsed to <= 1 member during removal; will handle cleanly below
        fallbackToFresh = true;
      } else {
        nextOf.set(predecessor, successor);
        revealedOf.set(predecessor, false);
        alreadyTouched.add(predecessor);
      }
    }

    // 2. Splice newly added attendees into the cycle with minimal disruption
    if (!fallbackToFresh && nextOf.size >= 2) {
      for (const newcomer of addedMembers) {
        const candidates = Array.from(nextOf.keys());
        // Priority 1: someone already modified in this batch (keeps total affected minimal!)
        let anchor = candidates.find((c) => alreadyTouched.has(c));
        // Priority 2: someone who hasn't revealed their Manito yet (0 disruption!)
        if (!anchor) {
          const unrevealed = candidates.filter((c) => !revealedOf.get(c));
          if (unrevealed.length > 0) {
            anchor = unrevealed[crypto.randomInt(0, unrevealed.length)];
          }
        }
        // Priority 3: random existing participant
        if (!anchor) {
          anchor = candidates[crypto.randomInt(0, candidates.length)];
        }

        const oldTarget = nextOf.get(anchor)!;
        nextOf.set(anchor, newcomer);
        revealedOf.set(anchor, false);
        alreadyTouched.add(anchor);

        nextOf.set(newcomer, oldTarget);
        revealedOf.set(newcomer, false);
      }
    } else {
      fallbackToFresh = true;
    }

    // 3. Strict mathematical invariant check (0 self-loops, 1:1 unique bijection)
    if (!fallbackToFresh) {
      const keys = Array.from(nextOf.keys());
      const vals = Array.from(nextOf.values());
      const valid =
        keys.length === nextParticipants.length &&
        new Set(vals).size === nextParticipants.length &&
        keys.every((k) => nextSet.has(k)) &&
        vals.every((v) => nextSet.has(v)) &&
        keys.every((k) => nextOf.get(k) !== k);
      if (!valid) {
        fallbackToFresh = true;
      }
    }

    const now = new Date().toISOString();
    let finalRows: ManitoAssignmentRecord[];
    if (fallbackToFresh) {
      finalRows = generateManitoCycle(nextParticipants);
    } else {
      finalRows = Array.from(nextOf.entries())
        .map(([giver_name, receiver_name]) => ({
          giver_name,
          receiver_name,
          revealed: Boolean(revealedOf.get(giver_name)),
          created_at: now,
        }))
        .sort((a, b) => a.giver_name.localeCompare(b.giver_name, "ko"));
    }

    // Persist to Supabase or local JSON store
    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      await sb.from("manito_assignments").delete().neq("giver_name", "__none__");
      const { data, error } = await sb
        .from("manito_assignments")
        .insert(
          finalRows.map((r) => ({
            giver_name: r.giver_name,
            receiver_name: r.receiver_name,
            revealed: r.revealed,
          }))
        )
        .select("*");
      if (error) throw error;
      finalRows = ((data || finalRows) as ManitoAssignmentRecord[]).sort((a, b) =>
        a.giver_name.localeCompare(b.giver_name, "ko")
      );
    } else {
      const store = readLocalStore();
      store.manito_assignments = finalRows;
      writeLocalStore(store);
    }

    const changedExisting = finalRows
      .filter(
        (r) =>
          originalNextOf.has(r.giver_name) &&
          originalNextOf.get(r.giver_name) !== r.receiver_name
      )
      .map((r) => r.giver_name);

    return {
      assignments: finalRows,
      changedExisting,
      addedMembers,
      removedMembers,
    };
  },

  // ---------------- SWIM VOTE (김민재 전용 주말 수영 투표 테스트 카드) ----------------
  /**
   * 주말 수영 투표 저장소. 새 DB 테이블 없이 posts 테이블의 숨김 행(JSON)에 보관하고,
   * 게시판 목록에서는 isSpecialBoardRow로 걸러 낸다. 로컬 개발에서는 .local-db.json을 쓴다.
   * 저장된 값이 없으면 빈 저장소.
   */
  async getSwimVoteStore(): Promise<SwimVoteStore> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", SWIM_VOTE_TITLE)
        .limit(1)
        .maybeSingle();
      return parseSwimVoteStore((data as { content?: string } | null)?.content);
    }
    const row = readLocalStore().posts.find((p) => isSwimVoteRow(p));
    return parseSwimVoteStore(row?.content);
  },

  async saveSwimVoteStore(
    actorUserId: string,
    store: SwimVoteStore
  ): Promise<SwimVoteStore> {
    const serialized = JSON.stringify(store);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", SWIM_VOTE_TITLE)
        .limit(1)
        .maybeSingle();
      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        await sb.from("posts").insert({
          author_id: actorUserId,
          author_nickname: "관리자",
          author_emoji: "🏊",
          title: SWIM_VOTE_TITLE,
          content: serialized,
          likes: [],
        });
      }
      return parseSwimVoteStore(serialized);
    }

    const local = readLocalStore();
    const existing = local.posts.find((p) => isSwimVoteRow(p));
    if (existing) {
      existing.content = serialized;
    } else {
      local.posts.push({
        id: crypto.randomUUID(),
        author_id: actorUserId,
        author_nickname: "관리자",
        author_emoji: "🏊",
        title: SWIM_VOTE_TITLE,
        content: serialized,
        likes: [],
        created_at: new Date().toISOString(),
      });
    }
    writeLocalStore(local);
    return parseSwimVoteStore(serialized);
  },

  // ---------------- SWIM PUSH (김민재 전용 주말 수영 투표 웹 푸시 구독) ----------------
  /**
   * 주말 수영 투표 웹 푸시 구독 저장소. 새 DB 테이블 없이 posts 테이블의 숨김 행(JSON)에 보관하고,
   * 게시판 목록에서는 isSpecialBoardRow로 걸러 낸다. 로컬 개발에서는 .local-db.json을 쓴다.
   */
  async getSwimPushStore(): Promise<SwimPushStore> {
    if (isSupabaseConfigured()) {
      const { data } = await getSupabase()
        .from("posts")
        .select("content")
        .eq("title", SWIM_PUSH_ROW_TITLE)
        .limit(1)
        .maybeSingle();
      return parseSwimPushStore((data as { content?: string } | null)?.content);
    }
    const row = readLocalStore().posts.find((p) => isSwimPushRow(p));
    return parseSwimPushStore(row?.content);
  },

  async saveSwimPushStore(
    actorUserId: string,
    store: SwimPushStore
  ): Promise<SwimPushStore> {
    const serialized = JSON.stringify(store);

    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      const { data: existing } = await sb
        .from("posts")
        .select("id")
        .eq("title", SWIM_PUSH_ROW_TITLE)
        .limit(1)
        .maybeSingle();
      if (existing && (existing as { id: string }).id) {
        await sb
          .from("posts")
          .update({ content: serialized })
          .eq("id", (existing as { id: string }).id);
      } else {
        await sb.from("posts").insert({
          author_id: actorUserId,
          author_nickname: "관리자",
          author_emoji: "🔔",
          title: SWIM_PUSH_ROW_TITLE,
          content: serialized,
          likes: [],
        });
      }
      return parseSwimPushStore(serialized);
    }

    const local = readLocalStore();
    const existing = local.posts.find((p) => isSwimPushRow(p));
    if (existing) {
      existing.content = serialized;
    } else {
      local.posts.push({
        id: crypto.randomUUID(),
        author_id: actorUserId,
        author_nickname: "관리자",
        author_emoji: "🔔",
        title: SWIM_PUSH_ROW_TITLE,
        content: serialized,
        likes: [],
        created_at: new Date().toISOString(),
      });
    }
    writeLocalStore(local);
    return parseSwimPushStore(serialized);
  },

  // ---------------- ADMIN DATA RESET ----------------
  async resetData(scope: "activity" | "full"): Promise<void> {
    const now = new Date().toISOString();
    if (isSupabaseConfigured()) {
      const sb = getSupabase();
      // Delete activity tables (using neq on uuid with nil-uuid deletes all rows cleanly)
      const nil = "00000000-0000-0000-0000-000000000000";
      await sb.from("messages").delete().neq("id", nil);
      await sb.from("threads").delete().neq("id", nil);
      await sb.from("comments").delete().neq("id", nil);
      await sb.from("posts").delete().neq("title", MINIGAME_TITLE);
      await sb.from("votes").delete().neq("id", nil);
      await sb.from("rolling_papers").delete().neq("id", nil);

      // Reshuffle Manito cleanly on reset (ignore error if table not migrated yet)
      try {
        await this.reshuffleManitoAssignments();
      } catch {
        // ignore if manito_assignments table not yet created
      }

      await sb
        .from("app_settings")
        .update({ voting_closed: false, results_revealed: false, updated_at: now })
        .eq("id", 1);

      if (scope === "full") {
        // Delete all non-admin users, and reset admin's profile completion cleanly
        await sb.from("users").delete().neq("name", ADMIN_NAME);
        await sb
          .from("users")
          .update({
            profile_completed: false,
            nickname_locked: false,
            mbti: "",
            age: "",
            favorite_pool: "",
            current_obsession: "",
            goal_2027: "",
          })
          .eq("name", ADMIN_NAME);
      }
      return;
    }

    const store = readLocalStore();
    store.votes = [];
    store.posts = store.posts.filter((p) => isMiniGameRow(p));
    store.comments = [];
    store.threads = [];
    store.messages = [];
    store.rolling_papers = [];
    store.manito_assignments = generateManitoCycle();
    store.settings = {
      voting_closed: false,
      results_revealed: false,
      updated_at: now,
    };
    if (scope === "full") {
      store.users = store.users.filter((u) => u.name === ADMIN_NAME);
      for (const u of store.users) {
        u.profile_completed = false;
        u.nickname_locked = false;
        u.mbti = "";
        u.age = "";
        u.favorite_pool = "";
        u.current_obsession = "";
        u.goal_2027 = "";
      }
    }
    writeLocalStore(store);
  },
};
