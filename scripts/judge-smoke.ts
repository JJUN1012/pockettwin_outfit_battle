import { parseArgs } from "node:util";
import { findOutfit } from "../data/outfits";
import { findTheme } from "../data/themes";
import { createJudgeProvider, judgeOutfit } from "../lib/judge/client";
import { readOutfitImage } from "../lib/judge/image";

type SmokeRun = {
  round: number;
  outfitId: string;
  result: Awaited<ReturnType<typeof judgeOutfit>>;
};

function standardDeviation(totals: readonly number[]): number {
  const mean = totals.reduce((sum, total) => sum + total, 0) / totals.length;
  const variance = totals.reduce((sum, total) => sum + (total - mean) ** 2, 0) / totals.length;
  return Math.sqrt(variance);
}

async function main() {
  const { values } = parseArgs({
    options: {
      single: { type: "boolean" },
      rounds: { type: "string" },
    },
  });
  const rounds = values.single ? 1 : Number(values.rounds ?? 5);
  if (!Number.isSafeInteger(rounds) || rounds < 1 || (values.single && values.rounds !== undefined)) {
    throw new Error("Use --single or --rounds with a positive integer.");
  }
  const provider = createJudgeProvider();
  console.log(`Provider ${provider.name}. Model ${provider.model}. Settings ${JSON.stringify(provider.settings)}.`);
  if (provider.name === "mock") {
    console.log("Mock provider: no API calls, fixed sample scores.");
  }

  const theme = findTheme("cheer-second");
  if (!theme) throw new Error("Sample theme cheer-second is missing.");
  const outfitIds = values.single ? ["outfit-01"] : ["outfit-01", "outfit-02"];
  const outfits = outfitIds.map((outfitId) => {
    const outfit = findOutfit(outfitId);
    if (!outfit) throw new Error(`Sample outfit ${outfitId} is missing.`);
    return outfit;
  });

  const runs: SmokeRun[] = [];
  for (let round = 1; round <= rounds; round++) {
    const batch = await Promise.all(outfits.map(async (outfit) => ({
      round,
      outfitId: outfit.outfitId,
      result: await judgeOutfit(theme, outfit, { provider, retry: !values.single }),
    })));
    runs.push(...batch);
  }

  for (const { outfitId, imageRef } of outfits) {
    if (!runs.some((run) => run.outfitId === outfitId && run.result.attempts.length > 0)) continue;
    const { width, height, bytes } = await readOutfitImage(imageRef);
    console.log(`${outfitId} image ${width}×${height}, ${bytes} bytes.`);
  }

  for (const { outfitId } of outfits) {
    const firstSuccess = runs.find((run) => run.outfitId === outfitId && run.result.ok);
    if (firstSuccess?.result.ok) {
      const scores = Object.fromEntries(firstSuccess.result.score.reviews.map(({ judgeId, individualScore }) =>
        [judgeId, individualScore],
      ));
      console.log(`${outfitId} first successful model scores ${JSON.stringify(scores)}.`);
    }
  }

  console.table(runs.flatMap(({ round, outfitId, result }) =>
    result.attempts.map((attempt, index) => ({
      round,
      outfitId,
      attempt: index + 1,
      valid: attempt.valid,
      failure: attempt.valid ? null : attempt.error.stage,
      total: attempt.valid ? attempt.total : null,
      ms: Math.round(attempt.durationMs),
      inputTokens: attempt.usage?.inputTokens ?? null,
      outputTokens: attempt.usage?.outputTokens ?? null,
    })),
  ));
  for (const { round, outfitId, result } of runs) {
    for (const [index, attempt] of result.attempts.entries()) {
      if (attempt.valid) continue;
      const { error } = attempt;
      const status = error.stage === "api" && error.status !== undefined ? `HTTP ${error.status}` : "no status";
      const detail = error.stage === "api" ? error.detail : error.message;
      console.error(`Round ${round} ${outfitId} attempt ${index + 1}: ${status} | ${detail.replace(/[\r\n\u2028\u2029]+/g, " ")}`);
    }
    if (!result.ok) {
      const rateLimited = result.attempts.some((attempt) =>
        !attempt.valid && attempt.error.stage === "api" && attempt.error.status === 429,
      );
      const hint = result.provider === "gemini" && rateLimited ? " 무료 등급 한도일 수 있음." : "";
      console.error(`Round ${round} ${outfitId} failed at ${result.error.stage}. ${result.error.message}${hint}`);
    }
  }

  // First pass is about the model: skip transient API failures and look at the first model response.
  const firstPass = runs.filter(({ result }) =>
    result.attempts.find((attempt) => attempt.valid || attempt.error.stage !== "api")?.valid,
  ).length;
  const succeeded = runs.filter(({ result }) => result.ok).length;
  const attempts = runs.flatMap(({ result }) => result.attempts);
  let inputTokens = 0;
  let outputTokens = 0;
  for (const { usage } of attempts) {
    if (!usage) continue;
    inputTokens += usage.inputTokens;
    outputTokens += usage.outputTokens;
  }
  const apiFailures = attempts.filter((attempt) => !attempt.valid && attempt.error.stage === "api").length;
  const latencies = attempts.map(({ durationMs }) => durationMs).sort((a, b) => a - b);
  const p90 = latencies[Math.ceil(latencies.length * 0.9) - 1];

  console.log(`First pass ${firstPass}/${runs.length}. Final success ${succeeded}/${runs.length}.`);
  console.log(`API requests ${attempts.length}. Transient API failures ${apiFailures}. p90 ${p90 === undefined ? "unavailable" : `${(p90 / 1000).toFixed(2)} s`}.`);
  console.log(`Total input tokens ${inputTokens}. Total output tokens ${outputTokens}.`);
  if (values.single) {
    process.exitCode = succeeded === 1 ? 0 : 1;
    return;
  }

  const stability = outfits.map(({ outfitId }) => {
    const totals = runs.flatMap((run) => run.outfitId === outfitId && run.result.ok ? [run.result.score.total] : []);
    const deviation = totals.length === rounds ? standardDeviation(totals) : null;
    return { outfitId, totals, deviation };
  });
  console.table(stability.map(({ outfitId, totals, deviation }) => ({
    outfitId, totals: totals.join(", "), standardDeviation: deviation?.toFixed(2) ?? null,
  })));

  const passed = firstPass >= Math.ceil(runs.length * 0.9)
    && succeeded === runs.length
    && stability.every(({ deviation }) => deviation !== null && deviation <= 25)
    && p90 !== undefined && p90 <= 30_000;
  console.log(passed ? "Smoke test passed." : "Smoke test failed.");
  process.exitCode = passed ? 0 : 1;
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
