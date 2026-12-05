import { z } from "zod";
import type { JudgeId } from "./judges";

export type { OutfitScore } from "./api-types";

function scoresSchema<T extends z.ZodType<number>>(score: T) {
  return z.strictObject({
    theme: score,
    artist: score,
    design: score,
    story: score,
    impact: score,
  } satisfies Record<JudgeId, T>);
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
