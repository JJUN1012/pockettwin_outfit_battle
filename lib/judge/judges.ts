export const JUDGE_IDS = ["theme", "artist", "design", "story", "impact"] as const;

export type JudgeId = (typeof JUDGE_IDS)[number];

export const JUDGE_LABELS: Record<JudgeId, string> = {
  theme: "정석형",
  artist: "예술가형",
  design: "디자이너형",
  story: "스토리텔러형",
  impact: "개성형",
};
