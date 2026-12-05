import { drawWithoutReplacement } from "./draw";

export type Opponent = {
  name: string;
  avatar: { emoji: string; color: string };
};

export const OPPONENTS: readonly Opponent[] = [
  { name: "코디요정", avatar: { emoji: "🧚", color: "#a56ce6" } },
  { name: "패션왕초보", avatar: { emoji: "🌱", color: "#3aa76d" } },
  { name: "소품수집가", avatar: { emoji: "👜", color: "#b77a49" } },
  { name: "반짝이중독", avatar: { emoji: "✨", color: "#da9b23" } },
  { name: "레트로덕후", avatar: { emoji: "📼", color: "#e07353" } },
  { name: "모자장수", avatar: { emoji: "🎩", color: "#5159a9" } },
  { name: "핑크러버", avatar: { emoji: "💗", color: "#df5794" } },
  { name: "무채색장인", avatar: { emoji: "🖤", color: "#555862" } },
  { name: "리본공주", avatar: { emoji: "🎀", color: "#cf5276" } },
  { name: "츄리닝신사", avatar: { emoji: "👟", color: "#2d978f" } },
  { name: "별빛디자이너", avatar: { emoji: "🌟", color: "#5487d5" } },
  { name: "고양이집사", avatar: { emoji: "🐈", color: "#9c6dba" } },
];

export const PLAYER_AVATAR: Opponent["avatar"] = { emoji: "👤", color: "#3265b1" };

export function drawOpponents(count: number, random = Math.random): Opponent[] {
  return drawWithoutReplacement(OPPONENTS, count, random);
}
