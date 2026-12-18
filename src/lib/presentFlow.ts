import { isCastingQuestion } from "@/lib/constants";
import { computeOverallStandings } from "@/lib/overallStandings";
import type { QuestionResult } from "@/lib/types";

export type StepKind =
  | "question"
  | "podium-3"
  | "reason-3"
  | "podium-2"
  | "reason-2"
  | "podium-1"
  | "reason-1"
  | "others"
  | "casting-board"
  | "free-wall"
  | "final-intro"
  | "final-podium-3"
  | "final-podium-2"
  | "final-podium-1"
  | "final-board";

export interface StepSpec {
  kind: StepKind;
  label: string;
}

export interface LiveStageState {
  isLive: boolean;
  slideIndex: number;
  stepIndex: number;
  zoomedCastingKey: string | null;
  confettiSeq: number;
  updatedAt: string;
  updatedBy: string;
}

export const DEFAULT_LIVE_STAGE_STATE: LiveStageState = {
  isLive: false,
  slideIndex: -1,
  stepIndex: 0,
  zoomedCastingKey: null,
  confettiSeq: 0,
  updatedAt: "",
  updatedBy: "",
};

export const STEP_SHORT_LABEL: Record<StepKind, string> = {
  question: "문항",
  "podium-3": "3등",
  "reason-3": "3등 이유",
  "podium-2": "2등",
  "reason-2": "2등 이유",
  "podium-1": "1등",
  "reason-1": "1등 이유",
  others: "기타",
  "casting-board": "캐스팅",
  "free-wall": "메시지",
  "final-intro": "최종 안내",
  "final-podium-3": "최종 3위",
  "final-podium-2": "최종 2위",
  "final-podium-1": "최종 1위",
  "final-board": "전체 순위표",
};

/**
 * 3등 발표 → 3등 이유 → 2등 발표 → 2등 이유 → 1등 발표(+폭죽) → 1등 이유 → 기타 등수·의견
 * 빈 순위(예: 공동 1위로 2위가 없는 경우)는 자동으로 건너뛴다.
 */
export function getStepsForSlide(
  slideIndex: number,
  results: QuestionResult[]
): StepSpec[] {
  if (slideIndex < 0) return [];

  if (slideIndex === results.length) {
    const { standings } = computeOverallStandings(results);
    const has3 = standings.some((s) => s.rank === 3);
    const has2 = standings.some((s) => s.rank === 2);
    const has1 = standings.some((s) => s.rank === 1);
    const steps: StepSpec[] = [{ kind: "final-intro", label: "최종 안내" }];
    if (has3) steps.push({ kind: "final-podium-3", label: "최종 3위" });
    if (has2) steps.push({ kind: "final-podium-2", label: "최종 2위" });
    if (has1) steps.push({ kind: "final-podium-1", label: "최종 1위" });
    steps.push({ kind: "final-board", label: "전체 순위표" });
    return steps;
  }

  const result = results[slideIndex];
  if (!result) return [];

  if (result.question.question_type === "free") {
    return [
      { kind: "question", label: "문항" },
      { kind: "free-wall", label: "자유 메시지" },
    ];
  }

  if (isCastingQuestion(result.question)) {
    return [
      { kind: "question", label: "문항" },
      { kind: "casting-board", label: "캐스팅 보드" },
    ];
  }

  const steps: StepSpec[] = [{ kind: "question", label: "문항" }];

  const has3 = result.rankings.some((r) => r.rank === 3);
  const has2 = result.rankings.some((r) => r.rank === 2);
  const has1 = result.rankings.some((r) => r.rank === 1);
  const hasRest = result.rankings.some((r) => r.rank > 3);

  if (has3) {
    steps.push({ kind: "podium-3", label: "3등 발표" });
    steps.push({ kind: "reason-3", label: "3등 이유" });
  }
  if (has2) {
    steps.push({ kind: "podium-2", label: "2등 발표" });
    steps.push({ kind: "reason-2", label: "2등 이유" });
  }
  if (has1) {
    steps.push({ kind: "podium-1", label: "1등 발표" });
    steps.push({ kind: "reason-1", label: "1등 이유" });
  }
  if (hasRest) {
    steps.push({ kind: "others", label: "기타 등수·의견" });
  }

  return steps;
}

export function getNextActionLabel(
  slideIndex: number,
  stepIndex: number,
  steps: StepSpec[],
  totalQuestions: number
): string {
  if (slideIndex === -1) return "시상식 시작하기";
  const nextStep = steps[stepIndex + 1];
  if (nextStep) {
    switch (nextStep.kind) {
      case "podium-3":
        return "3등 공개 🥉";
      case "reason-3":
        return "3등 이유 보기 🥉";
      case "podium-2":
        return "2등 공개 🥈";
      case "reason-2":
        return "2등 이유 보기 🥈";
      case "podium-1":
        return "1등 공개 🥇";
      case "reason-1":
        return "1등 이유 보기 🥇";
      case "others":
        return "기타 등수·의견 보기";
      case "casting-board":
        return "캐스팅 보드 공개 🎬";
      case "free-wall":
        return "자유 메시지 공개 💬";
      case "final-podium-3":
        return "최종 3위 공개 🥉";
      case "final-podium-2":
        return "최종 2위 공개 🥈";
      case "final-podium-1":
        return "최종 1위 공개 🏆";
      case "final-board":
        return "전체 메달 순위표 보기";
      default:
        return "다음으로";
    }
  }
  if (slideIndex < totalQuestions - 1) {
    return `다음 문항 (Q${slideIndex + 2})`;
  }
  if (slideIndex === totalQuestions - 1) {
    return "종합 최종 순위 🏆";
  }
  return "피날레 폭죽 🎉";
}

/** 현재 스텝에서 단상에 공개된 순위들을 반환한다 */
export function getRevealedPlacesForStep(kind: StepKind | undefined): {
  show3: boolean;
  show2: boolean;
  show1: boolean;
  justRevealed: 1 | 2 | 3 | null;
} {
  switch (kind) {
    case "podium-3":
    case "final-podium-3":
      return { show3: true, show2: false, show1: false, justRevealed: 3 };
    case "reason-3":
      return { show3: true, show2: false, show1: false, justRevealed: null };
    case "podium-2":
    case "final-podium-2":
      return { show3: true, show2: true, show1: false, justRevealed: 2 };
    case "reason-2":
      return { show3: true, show2: true, show1: false, justRevealed: null };
    case "podium-1":
    case "final-podium-1":
      return { show3: true, show2: true, show1: true, justRevealed: 1 };
    case "reason-1":
      return { show3: true, show2: true, show1: true, justRevealed: null };
    default:
      return { show3: false, show2: false, show1: false, justRevealed: null };
  }
}
