import { createHash } from "node:crypto";
import contract from "../../../battle-contract.json";
import { JUDGE_IDS } from "../schema";
import type { JudgeProvider } from "./types";

// Node timers clamp delays above this limit to 1 ms.
const MAX_TIMER_DELAY_MS = 2_147_483_647;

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
    async call({ outfitId }) {
      for (let remainingMs = delayMs; remainingMs > 0;) {
        const intervalMs = Math.min(remainingMs, MAX_TIMER_DELAY_MS);
        await new Promise<void>((resolve) => setTimeout(resolve, intervalMs));
        remainingMs -= intervalMs;
      }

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
