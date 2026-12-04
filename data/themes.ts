export type Theme = {
  id: string;
  title: string;
};

export const THEMES: readonly Theme[] = [
  { id: "cheer-second", title: "네가 응원하는데 어떻게 2등을 해" },
  // battle-contract.json 샘플 화면용 주제
  { id: "late-mage", title: "지각한 마법학교 학생" },
];

export function findTheme(id: string): Theme | undefined {
  return THEMES.find((t) => t.id === id);
}
