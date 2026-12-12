import type { QuestionType } from "./types";

export const APP_TITLE = "2026 SPLASH";
export const APP_SUBTITLE = "수영모임 송년회 어워즈";
export const APP_URL = "https://splash-2026-woad.vercel.app";

export const PARTY_EVENT = {
  title: "2026 SPLASH 수영모임 송년회",
  year: 2026,
  month: 12,
  day: 18,
  hour: 19,
  minute: 0,
  dateLabel: "12월 18일 (금) 오후 7:00",
  venueName: "산카이 숙대입구점",
  venueSub: "숙대입구역",
  venueFull: "산카이 숙대입구점 (숙대입구역)",
  naverMapUrl: "https://m.place.naver.com/place/34519105/home",
} as const;

export const BIRTH_YEARS = Array.from({ length: 31 }, (_, i) => {
  const year = 2008 - i; // 2008 down to 1978
  const short = String(year).slice(2);
  return {
    value: `${short}년생`,
    label: `${short}년생`,
  };
});

export const ADMIN_NAME = "김민재";
export const ADMIN_INITIAL_PIN = "2917";

/**
 * 오류 신고 — 어느 화면에서 문제가 생겼는지 고르는 칩.
 * 값이 그대로 저장되므로 문구를 바꾸면 지난 신고의 표시도 함께 바뀐다.
 */
export const BUG_REPORT_SCREENS = [
  "홈",
  "멤버카드",
  "어워즈",
  "롤링페이퍼",
  "게시판·더보기",
  "기타",
] as const;

export type BugReportScreen = (typeof BUG_REPORT_SCREENS)[number];

/** 캐스팅 보드(연예인·캐릭터 매칭) 질문 식별자 — 이 질문만 단상 대신 캐스팅 보드로 보여 준다. */
export const CASTING_QUESTION_TAG = "CASTING CALL";
export const CASTING_QUESTION_ORDER = 7;

export function isCastingQuestion(question: {
  tag?: string | null;
  order_index?: number | null;
}): boolean {
  return (
    question.tag === CASTING_QUESTION_TAG ||
    question.order_index === CASTING_QUESTION_ORDER
  );
}
/**
 * 숨김 테스트 계정 — 김민재 님이 홈에서 한 번 눌러 '일반 모임원 화면'을 확인할 때만 쓰는 계정.
 * ALLOWED_MEMBERS(모임원 명단)에는 절대 넣지 않는다. 명단에 없으므로 로그인·명단·투표 대상·
 * 롤링페이퍼·마니또 배정에서 모두 빠지고, 일반 모임원과 같은 권한(is_admin=false)만 가진다.
 */
export const TEST_MEMBER_NAME = "테스트";
/** 테스트 계정의 익명 닉네임 — 실제 모임원이 쓰고 싶어 할 이름을 차지하지 않도록 고정값을 쓴다. */
export const TEST_NICKNAME = "테스트 계정";
export const TEST_EMOJI = "🧪";
/** 테스트 모드에서 원래 관리자 계정으로 돌아갈 때 쓰는 서명 쿠키 이름 */
export const TEST_RETURN_COOKIE = "splash_admin_return";
/** 테스트 모드 유지 시간 (초) — 넘으면 자동으로 원래 계정 복귀가 막힌다. */
export const TEST_RETURN_MAX_AGE = 60 * 60 * 6;

export const MANITO_VIEWERS: readonly string[] = ["김민재", "원지영"] as const;
export const DEFAULT_MANITO_EXCLUDED: readonly string[] = [
  "신성찬",
  "송한솔",
] as const;

export const ALLOWED_MEMBERS: readonly string[] = [
  "구병건",
  "김민재",
  "김승주",
  "박성빈",
  "송한솔",
  "신성찬",
  "안형준",
  "옹효석",
  "원지영",
  "임굉건",
  "임장현",
  "정찬슬",
  "진효준",
] as const;

export const ADJECTIVES = [
  "졸린",
  "신난",
  "포동한",
  "수줍은",
  "행복한",
  "말랑한",
  "엉뚱한",
  "용감한",
  "상큼한",
  "반짝이는",
  "느긋한",
  "깜찍한",
  "열정적인",
  "배고픈",
  "우아한",
  "장난꾸러기",
  "몽글한",
  "씩씩한",
  "귀여운",
  "다정한",
  "명랑한",
  "설레는",
  "도도한",
  "부드러운",
  "호기심많은",
] as const;

export const ANIMALS: readonly { name: string; emoji: string }[] = [
  { name: "쿼카", emoji: "🦘" },
  { name: "수달", emoji: "🦦" },
  { name: "펭귄", emoji: "🐧" },
  { name: "돌고래", emoji: "🐬" },
  { name: "물개", emoji: "🦭" },
  { name: "햄스터", emoji: "🐹" },
  { name: "고양이", emoji: "🐱" },
  { name: "강아지", emoji: "🐶" },
  { name: "토끼", emoji: "🐰" },
  { name: "판다", emoji: "🐼" },
  { name: "여우", emoji: "🦊" },
  { name: "병아리", emoji: "🐥" },
  { name: "아기곰", emoji: "🧸" },
  { name: "다람쥐", emoji: "🐿️" },
  { name: "코알라", emoji: "🐨" },
  { name: "고래", emoji: "🐳" },
  { name: "오리", emoji: "🦆" },
  { name: "알파카", emoji: "🦙" },
  { name: "고슴도치", emoji: "🦔" },
  { name: "북극곰", emoji: "🐻‍❄️" },
] as const;

export interface CardPalette {
  id: number;
  name: string;
  gradient: string;
  accent: string;
  glow: string;
  textOnAccent: string;
  patternColor: string;
}

/** Spotify Year-End inspired vibrant graphic palettes */
export const SPOTIFY_PALETTES: readonly CardPalette[] = [
  {
    id: 0,
    name: "Neon Wave",
    gradient: "from-[#2B8CFF] via-[#1EC8FF] to-[#072A45]",
    accent: "#1EC8FF",
    glow: "rgba(30, 200, 255, 0.35)",
    textOnAccent: "#09090B",
    patternColor: "rgba(9, 9, 11, 0.14)",
  },
  {
    id: 1,
    name: "Neon Coral",
    gradient: "from-[#FF2E93] via-[#FF5E62] to-[#4A0E2E]",
    accent: "#FF2E93",
    glow: "rgba(255, 46, 147, 0.35)",
    textOnAccent: "#FFFFFF",
    patternColor: "rgba(255, 255, 255, 0.14)",
  },
  {
    id: 2,
    name: "Electric Aqua",
    gradient: "from-[#00E5FF] via-[#2563EB] to-[#0B1D4A]",
    accent: "#00E5FF",
    glow: "rgba(0, 229, 255, 0.35)",
    textOnAccent: "#09090B",
    patternColor: "rgba(9, 9, 11, 0.14)",
  },
  {
    id: 3,
    name: "Hyper Violet",
    gradient: "from-[#A855F7] via-[#6366F1] to-[#1E1042]",
    accent: "#C084FC",
    glow: "rgba(168, 85, 247, 0.35)",
    textOnAccent: "#09090B",
    patternColor: "rgba(255, 255, 255, 0.14)",
  },
  {
    id: 4,
    name: "Solar Gold",
    gradient: "from-[#FFD600] via-[#FF7A00] to-[#4D1E00]",
    accent: "#FFD600",
    glow: "rgba(255, 214, 0, 0.35)",
    textOnAccent: "#09090B",
    patternColor: "rgba(9, 9, 11, 0.14)",
  },
  {
    id: 5,
    name: "Acid Lime",
    gradient: "from-[#D9F99D] via-[#4ADE80] to-[#064E3B]",
    accent: "#A3E635",
    glow: "rgba(163, 230, 53, 0.35)",
    textOnAccent: "#09090B",
    patternColor: "rgba(9, 9, 11, 0.14)",
  },
  {
    id: 6,
    name: "Sunset Berry",
    gradient: "from-[#FB7185] via-[#C026D3] to-[#2E083A]",
    accent: "#F472B6",
    glow: "rgba(244, 114, 182, 0.35)",
    textOnAccent: "#09090B",
    patternColor: "rgba(255, 255, 255, 0.14)",
  },
  {
    id: 7,
    name: "Deep Ocean",
    gradient: "from-[#38BDF8] via-[#0EA5E9] to-[#082F49]",
    accent: "#38BDF8",
    glow: "rgba(56, 189, 248, 0.35)",
    textOnAccent: "#09090B",
    patternColor: "rgba(9, 9, 11, 0.14)",
  },
] as const;

export function getPalette(index: number): CardPalette {
  const safeIdx = ((index % SPOTIFY_PALETTES.length) + SPOTIFY_PALETTES.length) % SPOTIFY_PALETTES.length;
  return SPOTIFY_PALETTES[safeIdx];
}

export function getMemberThemeIndex(name: string): number {
  const idx = ALLOWED_MEMBERS.indexOf(name);
  return idx >= 0 ? idx % SPOTIFY_PALETTES.length : 0;
}

export interface DefaultQuestionSeed {
  order_index: number;
  text: string;
  tag: string;
  question_type: QuestionType;
  placeholder: string;
  theme_index: number;
}

export const DEFAULT_QUESTIONS: readonly DefaultQuestionSeed[] = [
  {
    order_index: 1,
    text: "우리 모임에서 첫인상이 가장 강렬했던(인상깊었던) 사람은?",
    tag: "FIRST IMPRESSION",
    question_type: "member",
    placeholder: "어떤 첫인상이 강렬했는지 간단히 적어주세요!",
    theme_index: 0,
  },
  {
    order_index: 2,
    text: "우리 모임에서 내가 느꼈던 첫인상과 가장 반전인 사람은?",
    tag: "PLOT TWIST",
    question_type: "member",
    placeholder: "처음엔 이랬는데 알고 보니 어땠나요?",
    theme_index: 1,
  },
  {
    order_index: 3,
    text: "우리 모임에서 유튜브를 시작하면 가장 논란이 될거같은 사람은?",
    tag: "HOT ISSUE",
    question_type: "member",
    placeholder: "어떤 영상으로 논란(?)이 될지 상상해서 적어주세요!",
    theme_index: 4,
  },
  {
    order_index: 4,
    text: "단 둘이 여행을 가야한다면 우리 모임에서 가장 같이 가고싶은 사람은?",
    tag: "TRAVEL MATE",
    question_type: "member",
    placeholder: "같이 여행 가면 좋을 것 같은 이유를 알려주세요!",
    theme_index: 2,
  },
  {
    order_index: 5,
    text: "우리 모임원 중 한 명으로 살 수 있다면, 가장 살아보고 싶은 사람은?",
    tag: "OTHER LIFE",
    question_type: "member",
    placeholder: "왜 이 분으로 살아보고 싶나요?",
    theme_index: 3,
  },
  {
    order_index: 6,
    text: "우리 모임에서 수영보다 다른것(?)에 더 관심이 많아 보이는 사람은?",
    tag: "OFF THE LANE",
    question_type: "member",
    placeholder: "수영보다 무엇에 더 관심이 많아 보이나요?",
    theme_index: 6,
  },
  {
    order_index: 7,
    text: "우리 모임원 중 한 명을 골라 연예인 또는 캐릭터(영화, 드라마 등)를 매칭하자면? (핑클 금지)",
    tag: "CASTING CALL",
    question_type: "member",
    placeholder: "매칭할 연예인/캐릭터와 이유를 적어주세요! (핑클 금지 🙅)",
    theme_index: 5,
  },
  {
    order_index: 8,
    text: "우리 모임에서 가장 중요한 요소! 수영복과의 조화로움♥ 가장 뛰어난 한 명을 꼽자면?",
    tag: "BEST SWIM FIT",
    question_type: "member",
    placeholder: "찰떡 수영복 핏을 칭찬해 주세요!",
    theme_index: 1,
  },
  {
    order_index: 9,
    text: "수영복과의 조화로움만 볼 수 없지! 샤워실 이용 매너 등 수영장 이용 애티튜드가 가장 바람직한 한 명을 꼽자면?",
    tag: "POOL MANNER",
    question_type: "member",
    placeholder: "어떤 매너가 인상적이었나요?",
    theme_index: 7,
  },
  {
    order_index: 10,
    text: "우리 모임에서 우리와 있을때랑 연애할때랑 가장 온도차가 심할거 같은 사람은?",
    tag: "GAP CHARM",
    question_type: "member",
    placeholder: "연애할 때 어떤 반전 모습이 있을 것 같나요?",
    theme_index: 3,
  },
  {
    order_index: 11,
    text: "우리 모임에서 내년에 더 가까워지고 싶은 사람은?",
    tag: "2027 CLOSER",
    question_type: "member",
    placeholder: "내년에 함께 해보고 싶은 것이나 한마디를 적어주세요!",
    theme_index: 0,
  },
  {
    order_index: 12,
    text: "마지막으로 하고싶은 말 자유롭게!",
    tag: "FINAL MESSAGE",
    question_type: "free",
    placeholder: "2026년 함께 수영해서 즐거웠어요! 모임원들에게 자유롭게 한마디 남겨주세요 🫧",
    theme_index: 4,
  },
] as const;
