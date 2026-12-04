import { createHash } from "node:crypto";
import contract from "../../../battle-contract.json";
import { MAX_TIMER_DELAY_MS, wait } from "../abort";
import { JUDGE_IDS } from "../schema";
import type { JudgeProvider } from "./types";

function fallbackScores(outfitId: string) {
  const hash = createHash("sha256").update(outfitId).digest();
  return Object.fromEntries(JUDGE_IDS.map((judgeId, index) => [judgeId, 20 + hash[index] % 26]));
}

export function createMockProvider(): JudgeProvider {
  const delayMs = Number(process.env.MOCK_JUDGE_DELAY_MS?.trim() || "0");
  if (!Number.isSafeInteger(delayMs) || delayMs < 0) {
    throw new Error("MOCK_JUDGE_DELAY_MS must be a non-negative integer.");
  }

  return {
    name: "mock",
    model: "battle-contract-sample",
    settings: { delayMs },
    async call({ outfitId, signal }) {
      for (let remainingMs = delayMs; remainingMs > 0;) {
        const intervalMs = Math.min(remainingMs, MAX_TIMER_DELAY_MS);
        await wait(intervalMs, signal);
        remainingMs -= intervalMs;
      }
      signal.throwIfAborted();

      const sample = contract.modelCalls.find(({ output }) => output.outfitId === outfitId)?.output;
      const output = sample ?? { outfitId, scores: fallbackScores(outfitId) };
      return {
        stopReason: "end_turn",
        text: JSON.stringify(output),
        usage: { inputTokens: 0, outputTokens: 0 },
      };
    },
  };
}
