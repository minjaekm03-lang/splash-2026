import { getMemberThemeIndex } from "@/lib/constants";
import type { QuestionResult } from "@/lib/types";

export interface MemberMedalDetail {
  questionNumber: number;
  questionText: string;
  tag: string;
  medal: 1 | 2 | 3;
  points: number;
  votes: number;
  reasons: string[];
}

export interface MemberVoteReason {
  questionNumber: number;
  tag: string;
  medal?: 1 | 2 | 3;
  reason: string;
}

export interface OverallStanding {
  rank: number;
  name: string;
  gold: number;
  silver: number;
  bronze: number;
  points: number;
  card_theme: number;
  details: MemberMedalDetail[];
  /** 투표자들이 실제로 적어준 이유 모음 (메달 부문 우선) */
  allReasons: MemberVoteReason[];
  /** 자동 생성 한 줄 총평 */
  autoSummary: string;
  /** 실제 표시할 최종 한 줄 총평 (관리자 수정값이 있으면 우선) */
  summary: string;
}

export interface OverallStandingsSummary {
  standings: OverallStanding[];
  countedQuestions: number;
  totalMedals: number;
}

const MEDAL_POINTS: Record<1 | 2 | 3, number> = {
  1: 3,
  2: 2,
  3: 1,
};

interface AwardMeta {
  /** 명사구 (예: "강렬한 첫인상") */
  clause: string;
  /** 관형절 (예: "강렬한 첫인상을 남긴") */
  modifier: string;
  /** 대표 칭호 (예: "존재감 확실한 첫인상 강자") */
  role: string;
}

const TAG_META_MAP: Record<string, AwardMeta> = {
  "FIRST IMPRESSION": {
    clause: "강렬한 첫인상",
    modifier: "첫 만남부터 확실한 존재감을 남긴",
    role: "모임 대표 첫인상 강자",
  },
  "PLOT TWIST": {
    clause: "예상 밖 반전 매력",
    modifier: "알고 지낼수록 새로운 면모가 드러나는",
    role: "볼수록 빠져드는 반전 매력캐",
  },
  "HOT ISSUE": {
    clause: "유튜브 논란(?) 예약",
    modifier: "어디로 튈지 모르는 화제성을 지닌",
    role: "모임 공식 화제 메이커",
  },
  "TRAVEL MATE": {
    clause: "최고의 여행 메이트",
    modifier: "어디든 믿고 함께 떠나고 싶은",
    role: "모두가 탐내는 여행 메이트",
  },
  "OTHER LIFE": {
    clause: "부러운 워너비 라이프",
    modifier: "누구나 한 번쯤 살아보고 싶어 하는",
    role: "모임 공식 워너비",
  },
  "OFF THE LANE": {
    clause: "수영장 밖 딴짓(?) 매력",
    modifier: "수영만큼이나 다채로운 관심사를 지닌",
    role: "자유영혼 매력캐",
  },
  "CASTING CALL": {
    clause: "찰떡 닮은꼴 캐릭터",
    modifier: "독보적인 캐릭터 싱크로율을 자랑하는",
    role: "모임 공식 씬스틸러",
  },
  "BEST SWIM FIT": {
    clause: "완벽한 수영복 핏",
    modifier: "수영복과의 찰떡 조화로움을 뽐내는",
    role: "수영장 베스트 드레서",
  },
  "POOL MANNER": {
    clause: "모범적인 수영장 매너",
    modifier: "세심한 배려와 깔끔한 태도로 신뢰받는",
    role: "수영장 매너 끝판왕",
  },
  "GAP CHARM": {
    clause: "반전 연애 온도차",
    modifier: "평소와는 또 다른 설레는 반전이 기대되는",
    role: "심쿵 갭차이 주인공",
  },
  "2027 CLOSER": {
    clause: "내년 더 친해지고 싶은 매력",
    modifier: "내년 한 해 더 가까워지고 싶은",
    role: "2027 최애 예약 멤버",
  },
};

const ORDER_TAG_FALLBACK: Record<number, string> = {
  1: "FIRST IMPRESSION",
  2: "PLOT TWIST",
  3: "HOT ISSUE",
  4: "TRAVEL MATE",
  5: "OTHER LIFE",
  6: "OFF THE LANE",
  7: "CASTING CALL",
  8: "BEST SWIM FIT",
  9: "POOL MANNER",
  10: "GAP CHARM",
  11: "2027 CLOSER",
};

function getAwardMeta(tag: string, questionNumber: number): AwardMeta {
  const normalized = (tag || "").trim().toUpperCase();
  if (normalized && TAG_META_MAP[normalized]) {
    return TAG_META_MAP[normalized];
  }
  const fallbackTag = ORDER_TAG_FALLBACK[questionNumber];
  if (fallbackTag && TAG_META_MAP[fallbackTag]) {
    return TAG_META_MAP[fallbackTag];
  }
  return {
    clause: `Q${questionNumber} 수상`,
    modifier: "모임원들의 뜨거운 지지를 받은",
    role: "2026 SPLASH 핵심 멤버",
  };
}

/** 한글 마지막 글자의 받침 여부 판별 (괄호/기호 제외) */
function hasBatchim(word: string): boolean {
  const cleaned = word.replace(/[^가-힣]/g, "");
  if (!cleaned) return false;
  const code = cleaned.charCodeAt(cleaned.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

function josa(word: string, withBatchim: string, withoutBatchim: string): string {
  return `${word}${hasBatchim(word) ? withBatchim : withoutBatchim}`;
}

interface ReasonVibe {
  /** 문장 앞머리에 붙는 부사구 (예: "유쾌한 에너지로") */
  lead: string;
  /** 명사 앞 수식구 (예: "유쾌한 에너지의") */
  adj: string;
  keywords: string[];
}

/** 투표 이유들 속에 반복되는 분위기·키워드를 종합해 자연스러운 색깔을 입힌다 */
const REASON_VIBES: readonly ReasonVibe[] = [
  {
    lead: "유쾌한 입담과 에너지로",
    adj: "유쾌한 에너지의",
    keywords: [
      "웃",
      "재밌",
      "재미",
      "유쾌",
      "드립",
      "개그",
      "예능",
      "텐션",
      "입담",
      "유머",
      "장난",
      "ㅋㅋ",
      "빵",
    ],
  },
  {
    lead: "따뜻한 배려와 친근함으로",
    adj: "다정하고 배려 깊은",
    keywords: [
      "친절",
      "배려",
      "다정",
      "따뜻",
      "착",
      "매너",
      "잘 챙",
      "챙겨",
      "편하",
      "편안",
      "스윗",
      "상냥",
      "부드",
    ],
  },
  {
    lead: "눈길을 끄는 비주얼과 센스로",
    adj: "센스 넘치는",
    keywords: [
      "잘생",
      "예쁘",
      "이쁘",
      "미남",
      "미녀",
      "비주얼",
      "모델",
      "피지컬",
      "어깨",
      "몸매",
      "핏",
      "스타일",
      "멋",
      "훈훈",
      "찰떡",
      "닮",
    ],
  },
  {
    lead: "거침없고 솔직한 매력으로",
    adj: "솔직하고 화끈한",
    keywords: [
      "솔직",
      "거침",
      "직설",
      "화끈",
      "논란",
      "폭탄",
      "필터",
      "돌직구",
      "파격",
      "자유",
      "독특",
      "엉뚱",
    ],
  },
  {
    lead: "차분하면서도 은근한 반전으로",
    adj: "차분하지만 매력 넘치는",
    keywords: [
      "조용",
      "차분",
      "과묵",
      "반전",
      "시크",
      "도도",
      "츤데레",
      "의외",
      "신비",
      "미스터리",
      "말수",
      "온도차",
    ],
  },
  {
    lead: "든든한 리더십과 존재감으로",
    adj: "든든하고 믿음직한",
    keywords: [
      "든든",
      "리더",
      "믿음",
      "책임",
      "운영",
      "성실",
      "꾸준",
      "열정",
      "진심",
      "실력",
      "잘하",
      "에이스",
      "고수",
      "갓생",
    ],
  },
  {
    lead: "기분 좋은 친화력과 밝은 분위기로",
    adj: "밝고 친근한",
    keywords: [
      "친해",
      "친화",
      "분위기",
      "밝",
      "인싸",
      "잘 어울",
      "호감",
      "귀엽",
      "귀여",
      "사랑",
      "해피",
      "긍정",
    ],
  },
];

function detectDominantVibe(allReasons: MemberVoteReason[]): ReasonVibe | null {
  if (allReasons.length === 0) return null;
  let bestVibe: ReasonVibe | null = null;
  let bestScore = 0;

  for (const vibe of REASON_VIBES) {
    let score = 0;
    for (const item of allReasons) {
      const text = item.reason;
      const weight = item.medal ? 2 : 1;
      for (const kw of vibe.keywords) {
        if (text.includes(kw)) {
          score += weight;
        }
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestVibe = vibe;
    }
  }

  return bestScore > 0 ? bestVibe : null;
}

function stableHash(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

/**
 * 수상 부문(Q1~Q11)과 투표 이유들의 전반적인 키워드·분위기를 종합해
 * 원문을 그대로 복붙하지 않고 자연스러운 하나의 한국어 문장으로 생성한다.
 */
function buildAutoSummary(
  name: string,
  details: MemberMedalDetail[],
  allReasons: MemberVoteReason[]
): string {
  const sortedDetails = details.slice().sort((a, b) => {
    if (a.medal !== b.medal) return a.medal - b.medal;
    if (b.votes !== a.votes) return b.votes - a.votes;
    return a.questionNumber - b.questionNumber;
  });

  const uniqueMetas: AwardMeta[] = [];
  const seenClauses = new Set<string>();
  for (const d of sortedDetails) {
    const meta = getAwardMeta(d.tag, d.questionNumber);
    if (!seenClauses.has(meta.clause)) {
      seenClauses.add(meta.clause);
      uniqueMetas.push(meta);
    }
  }

  const vibe = detectDominantVibe(allReasons);
  const variant = stableHash(name) % 2;

  // 3개 이상 부문 석권 — 종합 올라운더 톤
  if (uniqueMetas.length >= 3) {
    const [m1, m2, m3] = uniqueMetas;
    const prefix = vibe ? `${vibe.lead} ` : "";
    if (variant === 0) {
      return `${prefix}${m1.clause}부터 ${m2.clause}, ${m3.clause}까지 고루 휩쓴 모임 대표 올라운더`;
    }
    return `${josa(m1.clause, "과", "와")} ${m2.clause}, ${m3.clause}까지 모두 인정받은 ${
      vibe ? `${vibe.adj} ` : ""
    }다관왕 에이스`;
  }

  // 2개 부문 수상 — 두 매력을 하나의 서사로 연결
  if (uniqueMetas.length === 2) {
    const [m1, m2] = uniqueMetas;
    if (vibe) {
      return variant === 0
        ? `${vibe.lead} ${josa(m1.clause, "과", "와")} ${josa(
            m2.clause,
            "을",
            "를"
          )} 동시에 사로잡은 ${m1.role}`
        : `${josa(m1.clause, "과", "와")} ${josa(
            m2.clause,
            "을",
            "를"
          )} 모두 갖춘 ${vibe.adj} ${m1.role}`;
    }
    return variant === 0
      ? `${josa(m1.clause, "과", "와")} ${josa(
          m2.clause,
          "을",
          "를"
        )} 동시에 인정받은 ${m1.role}`
      : `${m2.modifier} 동시에 ${josa(m1.clause, "을", "를")} 뽐낸 ${m1.role}`;
  }

  // 1개 부문 수상 — 해당 부문 색깔 + 이유 분위기 융합
  if (uniqueMetas.length === 1) {
    const [m1] = uniqueMetas;
    if (vibe) {
      return variant === 0
        ? `${vibe.lead} ${m1.modifier} ${m1.role}`
        : `${m1.modifier} ${vibe.adj} ${m1.role}`;
    }
    return `${m1.modifier} ${m1.role}`;
  }

  return vibe
    ? `${vibe.lead} 2026 SPLASH를 빛낸 멤버`
    : "2026 SPLASH를 함께 빛낸 소중한 멤버";
}

/**
 * Q1~Q11 (question_type !== "free") 결과를 합산해 최종 순위를 계산한다.
 * - 금메달(1위): 3점, 은메달(2위): 2점, 동메달(3위): 1점
 * - Q7(캐스팅 콜)도 computeResults()에서 최다 언급 순으로 rankings(rank 1~3)가 계산되므로 동일하게 반영된다.
 * - 동점자는 공동 순위(예: 1, 1, 3)를 부여하며, 같은 총점 내에서는 금→은→동→가나다 순으로 정렬한다.
 */
export function computeOverallStandings(
  results: QuestionResult[],
  customSummaries?: Record<string, string> | null
): OverallStandingsSummary {
  const memberMap = new Map<
    string,
    {
      gold: number;
      silver: number;
      bronze: number;
      points: number;
      details: MemberMedalDetail[];
    }
  >();

  // 모든 Q1~Q11에서 멤버별로 받은 투표 이유를 모아 둔다 (메달 여부와 함께)
  const reasonMap = new Map<string, MemberVoteReason[]>();

  let countedQuestions = 0;
  let totalMedals = 0;

  results.forEach((result, idx) => {
    if (result.question.question_type === "free") return;
    countedQuestions += 1;

    const questionNumber = idx + 1;
    const tag = result.question.tag || "";

    for (const candidate of result.rankings) {
      const medal =
        candidate.rank === 1 || candidate.rank === 2 || candidate.rank === 3
          ? (candidate.rank as 1 | 2 | 3)
          : undefined;

      if (candidate.reasons && candidate.reasons.length > 0) {
        const list = reasonMap.get(candidate.name) ?? [];
        for (const r of candidate.reasons) {
          const cleaned = r.trim();
          if (!cleaned) continue;
          list.push({
            questionNumber,
            tag,
            medal,
            reason: cleaned,
          });
        }
        reasonMap.set(candidate.name, list);
      }

      if (!medal) continue;

      const pts = MEDAL_POINTS[medal];
      const existing = memberMap.get(candidate.name) ?? {
        gold: 0,
        silver: 0,
        bronze: 0,
        points: 0,
        details: [],
      };

      if (medal === 1) existing.gold += 1;
      else if (medal === 2) existing.silver += 1;
      else existing.bronze += 1;

      existing.points += pts;
      existing.details.push({
        questionNumber,
        questionText: result.question.text,
        tag,
        medal,
        points: pts,
        votes: candidate.count,
        reasons: (candidate.reasons || []).map((r) => r.trim()).filter(Boolean),
      });

      memberMap.set(candidate.name, existing);
      totalMedals += 1;
    }
  });

  const sorted = Array.from(memberMap.entries()).sort((a, b) => {
    if (b[1].points !== a[1].points) return b[1].points - a[1].points;
    if (b[1].gold !== a[1].gold) return b[1].gold - a[1].gold;
    if (b[1].silver !== a[1].silver) return b[1].silver - a[1].silver;
    if (b[1].bronze !== a[1].bronze) return b[1].bronze - a[1].bronze;
    return a[0].localeCompare(b[0], "ko");
  });

  const standings: OverallStanding[] = [];
  let currentRank = 1;

  for (let i = 0; i < sorted.length; i++) {
    const [name, info] = sorted[i];
    if (i > 0 && info.points < sorted[i - 1][1].points) {
      currentRank = i + 1;
    }

    const allReasons = (reasonMap.get(name) ?? []).slice().sort((a, b) => {
      const am = a.medal ?? 99;
      const bm = b.medal ?? 99;
      if (am !== bm) return am - bm;
      return a.questionNumber - b.questionNumber;
    });

    const autoSummary = buildAutoSummary(name, info.details, allReasons);
    const custom =
      customSummaries && typeof customSummaries[name] === "string"
        ? customSummaries[name].trim()
        : "";

    standings.push({
      rank: currentRank,
      name,
      gold: info.gold,
      silver: info.silver,
      bronze: info.bronze,
      points: info.points,
      card_theme: getMemberThemeIndex(name),
      details: info.details,
      allReasons,
      autoSummary,
      summary: custom || autoSummary,
    });
  }

  return {
    standings,
    countedQuestions,
    totalMedals,
  };
}
