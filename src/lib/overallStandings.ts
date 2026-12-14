import { getMemberThemeIndex } from "@/lib/constants";
import type { QuestionResult } from "@/lib/types";

export interface MemberMedalDetail {
  questionNumber: number;
  questionText: string;
  medal: 1 | 2 | 3;
  points: number;
  votes: number;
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

/**
 * Q1~Q11 (question_type !== "free") 결과를 합산해 최종 순위를 계산한다.
 * - 금메달(1위): 3점, 은메달(2위): 2점, 동메달(3위): 1점
 * - Q7(캐스팅 콜)도 computeResults()에서 최다 언급 순으로 rankings(rank 1~3)가 계산되므로 동일하게 반영된다.
 * - 동점자는 공동 순위(예: 1, 1, 3)를 부여하며, 같은 총점 내에서는 금→은→동→가나다 순으로 정렬한다.
 */
export function computeOverallStandings(
  results: QuestionResult[]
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

  let countedQuestions = 0;
  let totalMedals = 0;

  results.forEach((result, idx) => {
    if (result.question.question_type === "free") return;
    countedQuestions += 1;

    const questionNumber = idx + 1;

    for (const candidate of result.rankings) {
      if (candidate.rank !== 1 && candidate.rank !== 2 && candidate.rank !== 3) {
        continue;
      }

      const medal = candidate.rank as 1 | 2 | 3;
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
        medal,
        points: pts,
        votes: candidate.count,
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

    standings.push({
      rank: currentRank,
      name,
      gold: info.gold,
      silver: info.silver,
      bronze: info.bronze,
      points: info.points,
      card_theme: getMemberThemeIndex(name),
      details: info.details,
    });
  }

  return {
    standings,
    countedQuestions,
    totalMedals,
  };
}
