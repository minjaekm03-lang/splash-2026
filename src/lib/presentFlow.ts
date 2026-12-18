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
  | "casting-item"
  | "casting-board"
  | "free-item"
  | "free-wall"
  | "final-intro"
  | "final-podium-3"
  | "final-podium-2"
  | "final-podium-1"
  | "final-board";

export interface StepSpec {
  kind: StepKind;
  label: string;
  /** casting-item / free-item 에서 현재 몇 번째 카드인지 (0-based) */
  itemIndex?: number;
  totalItems?: number;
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
  "casting-item": "캐스팅",
  "casting-board": "전체 캐스팅",
  "free-item": "메시지",
  "free-wall": "전체 메시지",
  "final-intro": "최종 안내",
  "final-podium-3": "최종 3위",
  "final-podium-2": "최종 2위",
  "final-podium-1": "최종 1위",
  "final-board": "전체 순위표",
};

/**
 * 자유 메시지 순서를 모든 기기에서 동일하게 섞기 위한 결정적 해시 셔플.
 * (모든 폰이 같은 순서로 하나씩 넘어가야 하므로 Math.random 대신 내용 기반 해시 사용)
 */
export function shuffleFreeMessages(items: string[]): string[] {
  return items
    .map((text, idx) => {
      let hash = 2166136261 ^ idx;
      for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      return { text, key: hash >>> 0 };
    })
    .sort((a, b) => a.key - b.key)
    .map((x) => x.text);
}

/**
 * - 일반 문항: 문항 → 3등 → 3등 이유 → 2등 → 2등 이유 → 1등(+폭죽) → 1등 이유 → 기타
 * - Q7 캐스팅: 문항 → 1장씩 공개(0..N-1) → 전체 모아보기
 * - Q12 자유 메시지: 문항 → 1개씩 공개(0..N-1) → 전체 모아보기
 * - FINAL: 최종 안내 → 최종 3위 → 최종 2위 → 최종 1위(+폭죽) → 전체 순위표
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
    const total = result.freeResponses.length;
    const steps: StepSpec[] = [{ kind: "question", label: "문항" }];
    for (let i = 0; i < total; i++) {
      steps.push({
        kind: "free-item",
        label: `메시지 ${i + 1}/${total}`,
        itemIndex: i,
        totalItems: total,
      });
    }
    steps.push({ kind: "free-wall", label: "전체 메시지" });
    return steps;
  }

  if (isCastingQuestion(result.question)) {
    const total = result.castingCards?.length ?? 0;
    const steps: StepSpec[] = [{ kind: "question", label: "문항" }];
    for (let i = 0; i < total; i++) {
      steps.push({
        kind: "casting-item",
        label: `캐스팅 ${i + 1}/${total}`,
        itemIndex: i,
        totalItems: total,
      });
    }
    steps.push({ kind: "casting-board", label: "전체 캐스팅" });
    return steps;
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
      case "casting-item": {
        const n = (nextStep.itemIndex ?? 0) + 1;
        const tot = nextStep.totalItems ?? 0;
        return n === 1
          ? `첫 번째 캐스팅 공개 (1/${tot}) 🎬`
          : `다음 캐스팅 (${n}/${tot}) 🎬`;
      }
      case "casting-board":
        return "전체 캐스팅 모아보기 🎬";
      case "free-item": {
        const n = (nextStep.itemIndex ?? 0) + 1;
        const tot = nextStep.totalItems ?? 0;
        return n === 1
          ? `첫 번째 메시지 공개 (1/${tot}) 💬`
          : `다음 메시지 (${n}/${tot}) 💬`;
      }
      case "free-wall":
        return "전체 메시지 모아보기 💬";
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
