import {
  JUDGE_IDS,
  judgeIdSchema,
  modelResponseSchema,
  type OutfitScore,
} from "./schema";

export type ValidationStage =
  | "stop_reason"
  | "json"
  | "schema"
  | "outfitId"
  | "judges"
  | "range"
  | "derived_scores";

export class JudgeValidationError extends Error {
  constructor(
    readonly stage: ValidationStage,
    message: string,
  ) {
    super(message);
    this.name = "JudgeValidationError";
  }
}

function inRange(value: number, min: number, max: number): boolean {
  return value >= min && value <= max;
}

function sumScores(reviews: readonly { score: number }[]): number {
  return reviews.reduce((total, review) => total + review.score, 0);
}

export function parseJudgeResponse(
  response: { stop_reason: string | null; text: string },
  expectedOutfitId: string,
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

  const { outfitId, themeReference, reviews, total } = parsed.data;
  if (outfitId !== expectedOutfitId) {
    throw new JudgeValidationError("outfitId", "Model returned a different outfitId.");
  }

  const identifiedReviews = reviews.map((review) => {
    const judgeId = judgeIdSchema.safeParse(review.judgeId);
    if (!judgeId.success) {
      throw new JudgeValidationError("judges", "Model returned an unknown judgeId.");
    }
    return { ...review, judgeId: judgeId.data };
  });
  const uniqueJudges = new Set(identifiedReviews.map((review) => review.judgeId));
  if (uniqueJudges.size !== JUDGE_IDS.length || uniqueJudges.size !== reviews.length) {
    throw new JudgeValidationError("judges", "Each judge must appear exactly once.");
  }

  if (!inRange(themeReference, 0, 50)) {
    throw new JudgeValidationError("range", "themeReference must be between 0 and 50.");
  }
  for (const { judgeId, themeAdjustment, individualScore } of identifiedReviews) {
    const validAdjustment = judgeId === "theme"
      ? themeAdjustment === 0
      : inRange(themeAdjustment, -5, 5);
    if (!validAdjustment || !inRange(individualScore, 0, 50)) {
      throw new JudgeValidationError("range", `Adjustment or individualScore out of range for ${judgeId}.`);
    }
  }

  const calculatedReviews = identifiedReviews.map((review) => {
    const commonScore = Math.min(50, Math.max(0, themeReference + review.themeAdjustment));
    const score = commonScore + review.individualScore;
    if (commonScore !== review.commonScore || score !== review.score) {
      throw new JudgeValidationError("derived_scores", `Calculated scores differ for ${review.judgeId}.`);
    }
    return { ...review, commonScore, score };
  });
  const calculatedTotal = sumScores(calculatedReviews);
  if (calculatedTotal !== total) {
    throw new JudgeValidationError("derived_scores", "Calculated total differs from the model total.");
  }
  if (!calculatedReviews.every(({ score }) => inRange(score, 0, 100)) || !inRange(calculatedTotal, 0, 500)) {
    throw new JudgeValidationError("range", "Calculated score or total is out of range.");
  }

  return { outfitId, themeReference, reviews: calculatedReviews, total: calculatedTotal };
}

export function rankOutfits(
  outfits: readonly Omit<OutfitScore, "total">[],
): (OutfitScore & { rank: number })[] {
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
