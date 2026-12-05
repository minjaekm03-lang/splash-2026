export type DrinkCardCategory =
  | "진실 토크"
  | "지목 게임"
  | "미션 · 원샷"
  | "단체 건배";

export interface CustomDrinkCard {
  id: string;
  type: DrinkCardCategory;
  text: string;
  sub: string;
}

export interface CustomChosungQuiz {
  id: string;
  chosung: string;
  hint: string;
  answer: string;
}

export interface MiniGameConfig {
  cards: CustomDrinkCard[];
  bombTopics: string[];
  chosungQuizzes: CustomChosungQuiz[];
}

export const DEFAULT_MINIGAME_CONFIG: MiniGameConfig = {
  cards: [
    {
      id: "c1",
      type: "지목 게임",
      text: "우리 모임에서 첫인상과 지금 인상이 제일 다른 사람은?",
      sub: "하나 둘 셋 지목! 최다 득표자 한 잔 🥂",
    },
    {
      id: "c2",
      type: "진실 토크",
      text: "솔직히 수영장 가기 귀찮아서 핑계 대고 짼 적 있다?",
      sub: "자수하고 한 모금! 없으면 양옆 사람 짠 🍻",
    },
    {
      id: "c3",
      type: "지목 게임",
      text: "오늘 2차까지 제일 멀쩡하게 살아남을 것 같은 사람!",
      sub: "다 같이 지목! 뽑힌 사람 미리 체력 보충 원샷 🍺",
    },
    {
      id: "c4",
      type: "미션 · 원샷",
      text: "오른쪽 옆 사람 칭찬 3가지 5초 안에 말하기!",
      sub: "버벅이거나 못 채우면 바로 원샷 ⏱️",
    },
    {
      id: "c5",
      type: "진실 토크",
      text: "수영장에서 물 먹거나 수경 벗겨졌던 흑역사 하나 풀기!",
      sub: "안 웃기면 한 모금, 빵 터지면 면제 😂",
    },
    {
      id: "c6",
      type: "단체 건배",
      text: "지금 폰 배터리 50% 이하인 사람 전원 짠! 📱",
      sub: "방전 위험군끼리 단합 한 모금!",
    },
  ],
  bombTopics: [
    "수영 용품 · 장비 이름 대기",
    "술 · 맥주 · 하이볼 브랜드 대기",
    "서울 수영장 이름 대기",
    "수영 끝나고 먹고 싶은 음식 대기",
    "숙대 · 용산 안주/맛집 메뉴 대기",
    "우리 모임 멤버 이름 + 별명/장점 대기",
  ],
  chosungQuizzes: [
    { id: "q1", chosung: "ㅅㅇㄱ", hint: "오늘 송년회 장소!", answer: "수우가" },
    { id: "q2", chosung: "ㅅㅇㅌㄱ", hint: "수우가 인기 안주!", answer: "수육튀김" },
    { id: "q3", chosung: "ㅁㄴㄸ", hint: "오늘 송년회 비밀 이벤트", answer: "마니또" },
    { id: "q4", chosung: "ㅇㄹㅂ", hint: "수영 필수 장비", answer: "오리발" },
    { id: "q5", chosung: "ㅍㄹㅌ", hint: "수영 턴 기술", answer: "플립턴" },
    { id: "q6", chosung: "ㄷㄹㅍㅋ", hint: "접영의 핵심!", answer: "돌핀킥" },
  ],
};
