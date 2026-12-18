import { getMemberThemeIndex } from "@/lib/constants";
import type { QuestionResult } from "@/lib/types";

/**
 * 송년회 리허설용 가상 테스트 데이터 (?demo=1).
 * 실제 투표 데이터는 전혀 건드리지 않고, 아래 케이스를 전부 한 번에 테스트할 수 있도록 구성했다:
 * - Q1: 단독 1·2·3위 + 4위 이하 기타 등수/의견
 * - Q2: 공동 2위(박성빈 · 임굉건) 사람별 묶음 팝업 + 4위 이하 기타
 * - Q7: 캐스팅 콜 1장씩 공개 + 전체 모아보기
 * - Q12: 자유 메시지 1개씩 공개 + 전체 모아보기
 * - FINAL: 위 가상 Q1·Q2·Q7 합산 최종 3→2→1위 + 전체 순위표
 */
export const DEMO_RESULTS: QuestionResult[] = [
  {
    question: {
      id: "demo-q1",
      order_index: 1,
      text: "[테스트] 우리 모임에서 첫인상이 가장 강렬했던 사람은?",
      tag: "FIRST IMPRESSION",
      question_type: "member",
      placeholder: "",
      theme_index: 0,
    },
    totalVotes: 12,
    rankings: [
      {
        rank: 1,
        name: "원지영",
        count: 5,
        percentage: 42,
        reasons: [
          "처음 본 날부터 레인에서 포스가 남달랐음",
          "목소리랑 리액션이 너무 시원시원해서 기억에 딱 남음",
          "첫 모임 때 제일 먼저 말 걸어줘서 편했어요!",
          "수모 벗자마자 분위기가 확 바뀌는 강렬한 첫인상",
          "딱 봐도 이 모임의 중심 같았음",
        ],
        card_theme: getMemberThemeIndex("원지영"),
      },
      {
        rank: 2,
        name: "김민재",
        count: 3,
        percentage: 25,
        reasons: [
          "첫날부터 기획력 만렙 총무 포스",
          "앱까지 직접 만들어올 줄은 상상도 못함 ㅋㅋ",
          "웃으면서 다 챙겨주는 인상",
        ],
        card_theme: getMemberThemeIndex("김민재"),
      },
      {
        rank: 3,
        name: "구병건",
        count: 2,
        percentage: 17,
        reasons: [
          "처음엔 조용한 줄 알았는데 한마디 던질 때마다 빵 터짐",
          "스타트 뛰는 폼 보고 감탄함",
        ],
        card_theme: getMemberThemeIndex("구병건"),
      },
      {
        rank: 4,
        name: "진효준",
        count: 1,
        percentage: 8,
        reasons: ["수영장 들어올 때부터 훈훈한 분위기"],
        card_theme: getMemberThemeIndex("진효준"),
      },
      {
        rank: 4,
        name: "김승주",
        count: 1,
        percentage: 8,
        reasons: ["인사를 너무 밝게 해줘서 바로 기억남!"],
        card_theme: getMemberThemeIndex("김승주"),
      },
    ],
    freeResponses: [],
  },
  {
    question: {
      id: "demo-q2",
      order_index: 2,
      text: "[테스트 · 공동순위 확인] 첫인상과 가장 반전 매력이 큰 사람은?",
      tag: "PLOT TWIST",
      question_type: "member",
      placeholder: "",
      theme_index: 1,
    },
    totalVotes: 12,
    rankings: [
      {
        rank: 1,
        name: "안형준",
        count: 4,
        percentage: 33,
        reasons: [
          "차분해 보이는데 뒤풀이 가면 텐션 1등",
          "말수 적은 줄 알았더니 드립력이 미쳤음",
          "알고 보면 제일 유쾌한 반전캐",
          "조용히 다 웃기고 있음 ㅋㅋ",
        ],
        card_theme: getMemberThemeIndex("안형준"),
      },
      {
        rank: 2,
        name: "박성빈",
        count: 3,
        percentage: 25,
        reasons: [
          "처음엔 시크해 보였는데 알고 보니 리액션 부자",
          "친해지니까 장난기 엄청 많음!",
          "수영할 땐 진지한데 끝나면 제일 재밌음",
        ],
        card_theme: getMemberThemeIndex("박성빈"),
      },
      {
        rank: 2,
        name: "임굉건",
        count: 3,
        percentage: 25,
        reasons: [
          "묵묵할 줄 알았는데 은근한 개그 포인트가 있음",
          "볼수록 스윗하고 배려가 넘침",
          "반전 매력 1티어 인정",
        ],
        card_theme: getMemberThemeIndex("임굉건"),
      },
      {
        rank: 4,
        name: "임장현",
        count: 1,
        percentage: 8,
        reasons: ["알고 보니 섬세하게 다 챙겨줌"],
        card_theme: getMemberThemeIndex("임장현"),
      },
      {
        rank: 4,
        name: "정찬슬",
        count: 1,
        percentage: 8,
        reasons: ["은근히 승부욕 강해서 귀여움"],
        card_theme: getMemberThemeIndex("정찬슬"),
      },
    ],
    freeResponses: [],
  },
  {
    question: {
      id: "demo-q7",
      order_index: 7,
      text: "[테스트 · 1장씩 공개] 연예인 또는 캐릭터를 매칭하자면?",
      tag: "CASTING CALL",
      question_type: "member",
      placeholder: "",
      theme_index: 5,
    },
    totalVotes: 3,
    rankings: [
      {
        rank: 1,
        name: "옹효석",
        count: 1,
        percentage: 33,
        reasons: ["여유롭고 능청맞은 미소가 완전 닉 와일드"],
        card_theme: getMemberThemeIndex("옹효석"),
      },
      {
        rank: 1,
        name: "신성찬",
        count: 1,
        percentage: 33,
        reasons: ["표정이랑 눈빛이 프로도 그 자체 ㅋㅋ"],
        card_theme: getMemberThemeIndex("신성찬"),
      },
      {
        rank: 1,
        name: "송한솔",
        count: 1,
        percentage: 33,
        reasons: ["맑은 에너지가 애니메이션 주인공 느낌!"],
        card_theme: getMemberThemeIndex("송한솔"),
      },
    ],
    freeResponses: [],
    castingCards: [
      {
        key: "demo-cast-1",
        targetName: "옹효석",
        matchedName: "닉 와일드",
        workTitle: "주토피아",
        kindLabel: "애니메이션",
        imageUrl: "/casting/nick-wilde.jpg",
        reason: "여유롭고 능청맞은 미소가 완전 닉 와일드 그 자체!",
      },
      {
        key: "demo-cast-2",
        targetName: "신성찬",
        matchedName: "프로도",
        workTitle: "카카오프렌즈",
        kindLabel: "캐릭터",
        imageUrl: "/casting/frodo.jpg",
        reason: "표정이랑 눈빛이 프로도랑 싱크로율 200% ㅋㅋ",
      },
      {
        key: "demo-cast-3",
        targetName: "송한솔",
        matchedName: "포뇨",
        workTitle: "벼랑 위의 포뇨",
        kindLabel: "애니메이션",
        imageUrl: "",
        reason: "물 좋아하고 밝은 에너지가 딱 찰떡!",
      },
    ],
  },
  {
    question: {
      id: "demo-q12",
      order_index: 12,
      text: "[테스트 · 1개씩 공개] 마지막으로 하고싶은 말 자유롭게!",
      tag: "FINAL MESSAGE",
      question_type: "free",
      placeholder: "",
      theme_index: 4,
    },
    totalVotes: 3,
    rankings: [],
    freeResponses: [
      "2026년 한 해 동안 같이 수영해서 너무 행복했어요! 내년에도 다치지 말고 쭉 함께해요 🏊‍♂️✨",
      "처음 모임 들어올 땐 어색했는데 다들 너무 잘 챙겨줘서 매주 수영 가는 날만 기다렸습니다!",
      "오늘 송년회 끝까지 달려봅시다!! 2027년엔 접영 마스터 가즈아 🔥",
    ],
  },
];

export const DEMO_STANDINGS_SUMMARIES: Record<string, string> = {
  원지영: "첫인상부터 분위기까지 확실하게 사로잡은 테스트 1위",
  안형준: "반전 텐션과 드립력으로 모두를 웃게 한 분위기 메이커",
  김민재: "기획력과 추진력으로 모임을 이끄는 든든한 총무",
  박성빈: "시크한 첫인상 뒤에 숨은 리액션 부자",
  임굉건: "볼수록 스윗하고 은근한 개그감의 소유자",
};
