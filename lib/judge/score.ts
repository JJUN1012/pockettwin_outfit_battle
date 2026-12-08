import type { Ranking } from "./api-types";
import { JUDGE_IDS } from "./judges";
import {
  judgeOutputSchema,
  modelResponseSchema,
  type ModelScores,
  type OutfitScore,
} from "./schema";

export type ValidationStage =
  | "stop_reason"
  | "json"
  | "schema"
  | "outfitId"
  | "range";

export class JudgeValidationError extends Error {
  constructor(
    readonly stage: ValidationStage,
    message: string,
  ) {
    super(message);
    this.name = "JudgeValidationError";
  }
}

function sumScores(reviews: readonly { score: number }[]): number {
  return reviews.reduce((total, review) => total + review.score, 0);
}

const THEME_CURVE_POINTS = [
  [0, 0], [5, 3], [10, 7], [15, 12], [20, 19], [25, 30], [30, 37], [35, 42], [40, 45], [45, 48], [50, 50],
] as const;

export function curveThemeScore(raw: number): number {
  for (let i = 1; i < THEME_CURVE_POINTS.length; i++) {
    const [x1, y1] = THEME_CURVE_POINTS[i];
    if (raw <= x1) {
      const [x0, y0] = THEME_CURVE_POINTS[i - 1];
      return Math.round(y0 + ((raw - x0) * (y1 - y0)) / (x1 - x0));
    }
  }
  return 50;
}

export function parseJudgeResponse(
  response: { stop_reason: string | null; text: string },
  expectedOutfitId: string,
  { random = Math.random }: { random?: () => number } = {},
): OutfitScore {
  if (response.stop_reason !== "end_turn") {
    throw new JudgeValidationError("stop_reason", `Model stopped with ${response.stop_reason}.`);
  }

  let json: unknown;
  try {
    json = JSON.parse(response.text);
  } catch {
    throw new JudgeValidationError("json", "Model response is not valid JSON.");
  }

  const parsed = modelResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new JudgeValidationError("schema", "Model response does not match the score schema.");
  }

  const { outfitId, scores } = parsed.data;
  if (outfitId !== expectedOutfitId) {
    throw new JudgeValidationError("outfitId", "Model returned a different outfitId.");
  }

  if (!judgeOutputSchema.shape.scores.safeParse(scores).success) {
    throw new JudgeValidationError("range", "Each judge score must be an integer between 0 and 50.");
  }

  return buildOutfitScore(
    outfitId,
    { ...scores, theme: curveThemeScore(scores.theme) },
    Math.floor(random() * 3) - 1,
  );
}

export function buildOutfitScore(
  outfitId: string,
  scores: ModelScores,
  themeAdjustment: number,
): OutfitScore {
  const themeReference = scores.theme;
  const appliedThemeAdjustment = themeReference === 0 || themeReference === 50 ? 0 : themeAdjustment;
  const reviews = JUDGE_IDS.map((judgeId) => {
    const adjustment = judgeId === "theme" ? appliedThemeAdjustment : 0;
    const commonScore = Math.min(50, Math.max(0, themeReference + adjustment));
    const individualScore = scores[judgeId];
    const score = commonScore + individualScore;
    return { judgeId, themeAdjustment: adjustment, commonScore, individualScore, score };
  });

  return { outfitId, themeReference, reviews, total: sumScores(reviews) };
}

export function rankOutfits(
  outfits: readonly Omit<OutfitScore, "total">[],
): Ranking[] {
  const sorted = outfits
    .map((outfit) => ({ ...outfit, total: sumScores(outfit.reviews) }))
    // Plain code-unit order: locale collation can ignore punctuation such as "-".
    .sort((a, b) => b.total - a.total || (a.outfitId < b.outfitId ? -1 : a.outfitId > b.outfitId ? 1 : 0));

  let rank = 0;
  return sorted.map((outfit, index) => {
    if (outfit.total !== sorted[index - 1]?.total) {
      rank = index + 1;
    }
    return { ...outfit, rank };
  });
}
