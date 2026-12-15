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

/** 질문 태그/순번별 자연스러운 한국어 한 줄 키워드 */
const TAG_PHRASE_MAP: Record<string, string> = {
  "FIRST IMPRESSION": "강렬한 첫인상",
  "PLOT TWIST": "반전 매력",
  "HOT ISSUE": "유튜브 논란(?) 예약",
  "TRAVEL MATE": "최고의 여행 메이트",
  "OTHER LIFE": "살아보고 싶은 인생",
  "OFF THE LANE": "수영 외 딴짓(?) 만렙",
  "CASTING CALL": "찰떡 닮은꼴 캐릭터",
  "BEST SWIM FIT": "넘사벽 수영복 핏",
  "POOL MANNER": "완벽한 수영장 매너",
  "GAP CHARM": "연애 온도차 끝판왕",
  "2027 CLOSER": "내년 더 친해지고 싶은 멤버",
};

const ORDER_PHRASE_FALLBACK: Record<number, string> = {
  1: "강렬한 첫인상",
  2: "반전 매력",
  3: "유튜브 논란(?) 예약",
  4: "최고의 여행 메이트",
  5: "살아보고 싶은 인생",
  6: "수영 외 딴짓(?) 만렙",
  7: "찰떡 닮은꼴 캐릭터",
  8: "넘사벽 수영복 핏",
  9: "완벽한 수영장 매너",
  10: "연애 온도차 끝판왕",
  11: "내년 더 친해지고 싶은 멤버",
};

function getAwardPhrase(tag: string, questionNumber: number): string {
  const normalized = (tag || "").trim().toUpperCase();
  if (normalized && TAG_PHRASE_MAP[normalized]) {
    return TAG_PHRASE_MAP[normalized];
  }
  return ORDER_PHRASE_FALLBACK[questionNumber] || `Q${questionNumber} 부문`;
}

function cleanReasonSnippet(raw: string): string {
  const oneLine = raw.replace(/\s+/g, " ").trim();
  if (!oneLine) return "";
  if (oneLine.length <= 34) return oneLine;
  return `${oneLine.slice(0, 33).trimEnd()}…`;
}

/**
 * 멤버의 메달 부문과 실제 투표 이유를 조합해 자연스러운 한 줄 총평을 만든다.
 */
function buildAutoSummary(
  details: MemberMedalDetail[],
  allReasons: MemberVoteReason[]
): string {
  // 메달 순위(금→은→동) -> 득표수 높은 순으로 대표 부문 선정
  const sortedDetails = details.slice().sort((a, b) => {
    if (a.medal !== b.medal) return a.medal - b.medal;
    if (b.votes !== a.votes) return b.votes - a.votes;
    return a.questionNumber - b.questionNumber;
  });

  const phrases = Array.from(
    new Set(
      sortedDetails.map((d) => getAwardPhrase(d.tag, d.questionNumber))
    )
  );

  // 너무 짧거나 너무 긴 문장보다 한 줄에 깔끔하게 읽히는 대표 이유 선택
  const medaledReasons = allReasons
    .filter((r) => r.medal !== undefined && r.reason.trim().length > 0)
    .map((r) => r.reason.replace(/\s+/g, " ").trim());
  const pool =
    medaledReasons.length > 0
      ? medaledReasons
      : allReasons.map((r) => r.reason.replace(/\s+/g, " ").trim()).filter(Boolean);

  const bestReasonRaw =
    pool.find((r) => r.length >= 6 && r.length <= 30) ||
    pool.find((r) => r.length >= 4) ||
    pool[0] ||
    "";
  const highlight = cleanReasonSnippet(bestReasonRaw);

  if (phrases.length >= 2) {
    const headline = `${phrases[0]} · ${phrases[1]}`;
    return highlight ? `${headline} — “${highlight}”` : `${headline} 부문 모두 접수`;
  }
  if (phrases.length === 1) {
    return highlight
      ? `${phrases[0]} — “${highlight}”`
      : `${phrases[0]} 부문에서 돋보인 멤버`;
  }
  return highlight ? `“${highlight}”` : "2026 SPLASH를 빛낸 멤버";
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

    const autoSummary = buildAutoSummary(info.details, allReasons);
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
