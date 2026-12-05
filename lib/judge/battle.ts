import type { Outfit } from "../../data/outfits";
import type { Theme } from "../../data/themes";
import { MAX_TIMER_DELAY_MS } from "./abort";
import type { BattleSuccessResponse, CancellationReason } from "./api-types";
import { createJudgeProvider, judgeOutfit, type JudgeResult } from "./client";
import { JUDGE_IDS } from "./judges";
import type { JudgeProvider } from "./providers/types";
import type { ModelScores, OutfitScore } from "./schema";
import { buildOutfitScore, rankOutfits } from "./score";

const MAX_CONCURRENCY = 4;
const DEFAULT_BATTLE_TIMEOUT_MS = 240_000;

type BattleResult =
  | ({ ok: true } & BattleSuccessResponse)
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
  {
    provider, random, concurrency = MAX_CONCURRENCY,
    timeoutMs = Number(process.env.JUDGE_BATTLE_TIMEOUT_MS?.trim() || DEFAULT_BATTLE_TIMEOUT_MS),
  }: {
    provider?: JudgeProvider;
    random?: () => number;
    concurrency?: number;
    timeoutMs?: number;
  } = {},
): Promise<BattleResult> {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) {
    throw new RangeError("Battle concurrency must be a positive integer.");
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMER_DELAY_MS) {
    throw new RangeError(`JUDGE_BATTLE_TIMEOUT_MS must be an integer between 1 and ${MAX_TIMER_DELAY_MS}.`);
  }
  const judgeProvider = provider ?? createJudgeProvider();
  if (judgeProvider.name !== "mock") {
    const outfitIds = outfits.filter(({ placeholder }) => placeholder).map(({ outfitId }) => outfitId);
    if (outfitIds.length > 0) {
      console.warn(JSON.stringify({ event: "placeholder_outfits", outfitIds }));
    }
  }
  const controller = new AbortController();
  const { signal } = controller;
  const deadline = new Error("Battle deadline exceeded.");
  const scores: OutfitScore[] = [];
  const failures: { outfitId: string; stage: string; attempts: number }[] = [];
  let nextOutfit = 0;
  let unrecoverable = false;

  async function judgeRemainingOutfits() {
    try {
      while (!signal.aborted && nextOutfit < outfits.length) {
        const outfit = outfits[nextOutfit++];
        const result = await judgeOutfit(theme, outfit, { provider: judgeProvider, random, signal });
        // Once cancellation is decided, interrupted peers do not change its reason or failed IDs.
        if (signal.aborted && signal.reason !== deadline) return;
        logJudgment(outfit.outfitId, result);

        if (result.ok) {
          scores.push(result.score);
        } else {
          failures.push({ outfitId: outfit.outfitId, stage: result.error.stage, attempts: result.attempts.length });
          unrecoverable ||= !result.error.retryable;
          if (unrecoverable || failures.length >= 2) controller.abort();
        }
      }
    } catch (error) {
      controller.abort();
      throw error;
    }
  }

  const workerCount = Math.min(concurrency, MAX_CONCURRENCY, outfits.length);
  const timer = setTimeout(() => controller.abort(deadline), timeoutMs);
  try {
    await Promise.all(Array.from({ length: workerCount }, judgeRemainingOutfits));
  } finally {
    clearTimeout(timer);
  }

  if (signal.reason === deadline) {
    // Outfits still in the queue also missed the deadline.
    for (const { outfitId } of outfits.slice(nextOutfit)) {
      failures.push({ outfitId, stage: "aborted", attempts: 0 });
    }
  }
  if (unrecoverable || failures.length >= 2) {
    return {
      ok: false,
      reason: unrecoverable ? "unrecoverable" : "multiple_failures",
      failedOutfitIds: failures.map(({ outfitId }) => outfitId).sort(),
    };
  }
  if (failures.length === 1) {
    const { outfitId, stage, attempts } = failures[0];
    const averagedScores = averageModelScores(scores);
    const fallbackScore = buildOutfitScore(outfitId, averagedScores, 0);
    console.warn(JSON.stringify({
      event: "average_fallback",
      themeId: theme.id,
      outfitId,
      failure: { stage, attempts },
      averagedScores,
      sourceOutfitIds: scores.map(({ outfitId }) => outfitId).sort(),
      total: fallbackScore.total,
    }));
    scores.push({ ...fallbackScore, fallback: "average" });
  }
  return { ok: true, theme: { id: theme.id, title: theme.title }, rankings: rankOutfits(scores) };
}
