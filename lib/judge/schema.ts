import { z } from "zod";

export const JUDGE_IDS = ["theme", "artist", "design", "story", "impact"] as const;

function scoresSchema<T extends z.ZodType<number>>(score: T) {
  return z.strictObject({
    theme: score,
    artist: score,
    design: score,
    story: score,
    impact: score,
  });
}

// Validate shape first so identity is checked before the score limits.
export const modelResponseSchema = z.strictObject({
  outfitId: z.string(),
  scores: scoresSchema(z.number()),
});

export const judgeOutputSchema = modelResponseSchema.extend({
  scores: scoresSchema(z.int().min(0).max(50)),
});

export type ModelScores = z.infer<typeof judgeOutputSchema>["scores"];

export type OutfitScore = {
  outfitId: string;
  themeReference: number;
  reviews: {
    judgeId: (typeof JUDGE_IDS)[number];
    themeAdjustment: number;
    commonScore: number;
    individualScore: number;
    score: number;
  }[];
  total: number;
  fallback?: "average";
};
