import { drawWithoutReplacement } from "./draw";

export type Theme = {
  id: string;
  title: string;
  sample?: true;
};

export const THEMES: readonly Theme[] = [
  { id: "cheer-second", title: "네가 응원하는데 어떻게 2등을 해" },
  { id: "dino-last-supper", title: "공룡에게 잡아먹히기 전 마지막 만찬" },
  { id: "alien-interview-late", title: "외계인 회사 면접에 지각한 날" },
  { id: "penguin-wedding-guest", title: "펭귄 결혼식 하객인데 축의금을 잃어버림" },
  { id: "zombie-day3-picnic", title: "좀비 사태 3일째, 그래도 소풍은 간다" },
  { id: "joseon-grandma-outing", title: "조선시대로 시간여행 간 할머니의 첫 외출" },
  { id: "cat-president-guard", title: "고양이 대통령 취임식 경호원" },
  { id: "haunted-hotel-checkout", title: "귀신 나오는 호텔 체크아웃 10분 전" },
  { id: "space-store-night-shift", title: "우주정거장 편의점 야간 알바" },
  { id: "kidnapped-by-pirates-exam", title: "시험 기간에 해적선에 납치됨" },
  { id: "melting-snowman-date", title: "한여름에 녹아 가는 눈사람의 마지막 데이트" },
  { id: "robot-first-love", title: "로봇이 처음 사랑에 빠진 날" },
  { id: "mushroom-ceo-vacation", title: "버섯 숲 대기업 회장님의 휴가" },
  // battle-contract.json 샘플 화면용 주제
  { id: "late-mage", title: "지각한 마법학교 학생", sample: true },
];

const DRAWABLE_THEMES = THEMES.filter(({ sample }) => !sample);

export function drawThemes(count: number, random = Math.random): Theme[] {
  return drawWithoutReplacement(DRAWABLE_THEMES, count, random);
}

export function findTheme(id: string): Theme | undefined {
  return THEMES.find((t) => t.id === id);
}
