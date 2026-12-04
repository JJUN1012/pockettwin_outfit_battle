import type { Outfit } from "../../data/outfits";
import type { Theme } from "../../data/themes";
import { createJudgeProvider, judgeOutfit, type JudgeResult } from "./client";
import type { JudgeProvider } from "./providers/types";
import { JUDGE_IDS, type ModelScores, type OutfitScore } from "./schema";
import { buildOutfitScore, rankOutfits } from "./score";

const MAX_CONCURRENCY = 4;

export type CancellationReason = "multiple_failures" | "unrecoverable";

type BattleResult =
  | { ok: true; theme: Theme; rankings: ReturnType<typeof rankOutfits> }
  | { ok: false; reason: CancellationReason; failedOutfitIds: string[] };

function averageModelScores(scoredOutfits: readonly OutfitScore[]): ModelScores {
  const scores: ModelScores = { theme: 0, artist: 0, design: 0, story: 0, impact: 0 };
  for (const outfit of scoredOutfits) {
    scores.theme += outfit.themeReference;
    for (const { judgeId, individualScore } of outfit.reviews) {
      if (judgeId !== "theme") scores[judgeId] += individualScore;
    }
  }
  for (const judgeId of JUDGE_IDS) {
    scores[judgeId] = Math.round(scores[judgeId] / scoredOutfits.length);
  }
  return scores;
}

function logJudgment(outfitId: string, result: JudgeResult): void {
  let inputTokens = 0;
  let outputTokens = 0;
  const errors = [];
  for (const attempt of result.attempts) {
    inputTokens += attempt.usage?.inputTokens ?? 0;
    outputTokens += attempt.usage?.outputTokens ?? 0;
    if (!attempt.valid) errors.push(attempt.error);
  }
  if (!result.ok && result.attempts.length === 0) errors.push(result.error);

  const line = JSON.stringify({
    outfitId,
    provider: result.provider,
    model: result.model,
    attempts: result.attempts.length,
    ok: result.ok,
    stage: result.ok ? null : result.error.stage,
    inputTokens,
    outputTokens,
    errors,
  });
  if (errors.length > 0) console.error(line);
  else console.info(line);
}

export async function runBattle(
  theme: Theme,
  outfits: readonly Outfit[],
  { provider = createJudgeProvider(), random, concurrency = MAX_CONCURRENCY }: {
    provider?: JudgeProvider;
    random?: () => number;
    concurrency?: number;
  } = {},
): Promise<BattleResult> {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
    throw new RangeError("Battle concurrency must be a positive integer.");
  }
  const scores: OutfitScore[] = [];
  const failures: { outfitId: string; result: Extract<JudgeResult, { ok: false }> }[] = [];
  let nextOutfit = 0;
  let unrecoverable = false;
  let stopped = false;

  async function judgeRemainingOutfits() {
    try {
      while (!stopped && nextOutfit < outfits.length) {
        const outfit = outfits[nextOutfit++];
        const result = await judgeOutfit(theme, outfit, { provider, random });
        logJudgment(outfit.outfitId, result);

        if (result.ok) {
          if (!stopped) scores.push(result.score);
        } else {
          // In-flight failures still determine which cancellation reason takes precedence.
          failures.push({ outfitId: outfit.outfitId, result });
          unrecoverable ||= !result.error.retryable;
          stopped ||= unrecoverable || failures.length >= 2;
        }
      }
    } catch (error) {
      stopped = true;
      throw error;
    }
  }

  const workerCount = Math.min(concurrency, MAX_CONCURRENCY, outfits.length);
  const workers = await Promise.allSettled(Array.from({ length: workerCount }, judgeRemainingOutfits));
  const unexpectedFailure = workers.find((worker) => worker.status === "rejected");
  if (unexpectedFailure) throw unexpectedFailure.reason;

  if (unrecoverable || failures.length >= 2) {
    return {
      ok: false,
      reason: unrecoverable ? "unrecoverable" : "multiple_failures",
      failedOutfitIds: failures.map(({ outfitId }) => outfitId).sort(),
    };
  }
  if (failures.length === 1) {
    const { outfitId, result } = failures[0];
    const averagedScores = averageModelScores(scores);
    const fallbackScore = buildOutfitScore(outfitId, averagedScores, 0);
    console.warn(JSON.stringify({
      event: "average_fallback",
      themeId: theme.id,
      outfitId,
      failure: { stage: result.error.stage, attempts: result.attempts.length },
      averagedScores,
      sourceOutfitIds: scores.map(({ outfitId }) => outfitId).sort(),
      total: fallbackScore.total,
    }));
    scores.push({ ...fallbackScore, fallback: "average" });
  }
  return { ok: true, theme: { id: theme.id, title: theme.title }, rankings: rankOutfits(scores) };
}
