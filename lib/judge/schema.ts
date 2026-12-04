import { z } from "zod";

export const JUDGE_IDS = ["theme", "artist", "design", "story", "impact"] as const;
export const judgeIdSchema = z.enum(JUDGE_IDS);

const reviewSchema = z.strictObject({
  judgeId: z.string(),
  themeAdjustment: z.int(),
  commonScore: z.int(),
  individualScore: z.int(),
  score: z.int(),
});

// Validate the response shape before checking its identity and scoring rules.
export const modelResponseSchema = z.strictObject({
  outfitId: z.string(),
  themeReference: z.int(),
  reviews: z.array(reviewSchema),
  total: z.int(),
});

export const judgeOutputSchema = modelResponseSchema.extend({
  themeReference: z.int().min(0).max(50),
  reviews: z.array(reviewSchema.extend({
    judgeId: judgeIdSchema,
    themeAdjustment: z.int().min(-5).max(5),
    commonScore: z.int().min(0).max(50),
    individualScore: z.int().min(0).max(50),
    score: z.int().min(0).max(100),
  })).length(5),
  total: z.int().min(0).max(500),
});

export type OutfitScore = z.infer<typeof judgeOutputSchema>;
