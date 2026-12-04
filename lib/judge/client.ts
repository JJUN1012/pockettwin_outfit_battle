import type { Outfit } from "../../data/outfits";
import type { Theme } from "../../data/themes";
import { readOutfitImage } from "./image";
import { buildJudgePrompt } from "./prompt";
import { createAnthropicProvider } from "./providers/anthropic";
import { createGeminiProvider } from "./providers/gemini";
import { createOpenAIProvider } from "./providers/openai";
import { ProviderApiError, type JudgeImage, type JudgeProvider, type ProviderResponse } from "./providers/types";
import type { OutfitScore } from "./schema";
import { JudgeValidationError, parseJudgeResponse, type ValidationStage } from "./score";

type JudgeFailure = {
  stage: ValidationStage | "image" | "refusal";
  message: string;
} | { stage: "api"; message: string; status?: number; detail: string };

// Model responses that break the rules and transient API failures are retried separately.
const INVALID_RESPONSE_RETRIES = 2;
const API_ERROR_RETRIES = 2;
const API_RETRY_BASE_DELAY_MS = 1_000;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

type JudgeAttempt = {
  durationMs: number;
  usage?: ProviderResponse["usage"];
} & ({ valid: true; total: number } | { valid: false; error: JudgeFailure });

export type JudgeResult = { provider: JudgeProvider["name"]; model: string; attempts: JudgeAttempt[] } & (
  | { ok: true; score: OutfitScore }
  | { ok: false; error: JudgeFailure }
);

export function createJudgeProvider(): JudgeProvider {
  switch (process.env.JUDGE_PROVIDER?.trim()) {
    case undefined:
    case "":
    case "gemini":
      return createGeminiProvider();
    case "anthropic":
      return createAnthropicProvider();
    case "openai":
      return createOpenAIProvider();
    default:
      throw new Error("JUDGE_PROVIDER must be gemini, anthropic, or openai.");
  }
}

export async function judgeOutfit(
  theme: Theme,
  outfit: Outfit,
  { provider = createJudgeProvider(), retry = true, sleep = wait }: {
    provider?: JudgeProvider;
    retry?: boolean;
    sleep?: typeof wait;
  } = {},
): Promise<JudgeResult> {
  const attempts: JudgeAttempt[] = [];
  const result = { provider: provider.name, model: provider.model, attempts };
  let image: JudgeImage;
  try {
    const { mediaType, base64 } = await readOutfitImage(outfit.imageRef);
    image = { mediaType, base64 };
  } catch {
    return { ...result, ok: false, error: { stage: "image", message: "Could not read a PNG or JPEG outfit image." } };
  }

  const prompt = buildJudgePrompt(theme, outfit);
  let invalidRetriesRemaining = retry ? INVALID_RESPONSE_RETRIES : 0;
  let apiRetriesRemaining = retry ? API_ERROR_RETRIES : 0;
  for (let apiRetry = 0; ; ) {
    const start = performance.now();
    let response: ProviderResponse;
    try {
      response = await provider.call({ image, prompt });
    } catch (cause) {
      if (!(cause instanceof ProviderApiError)) throw cause;
      const error: JudgeFailure = { stage: "api", message: cause.message, status: cause.status, detail: cause.detail };
      attempts.push({ valid: false, error, durationMs: performance.now() - start });
      if (cause.transient && apiRetriesRemaining-- > 0) {
        await sleep(API_RETRY_BASE_DELAY_MS * 2 ** apiRetry++);
        continue;
      }
      return { ...result, ok: false, error };
    }

    const durationMs = performance.now() - start;
    const { stopReason, text, usage } = response;
    if (stopReason === "refusal") {
      const error: JudgeFailure = { stage: "refusal", message: "Model declined to judge this image." };
      attempts.push({ valid: false, error, durationMs, usage });
      return { ...result, ok: false, error };
    }
    try {
      const score = parseJudgeResponse({ stop_reason: stopReason, text }, outfit.outfitId);
      attempts.push({ valid: true, total: score.total, durationMs, usage });
      return { ...result, ok: true, score };
    } catch (cause) {
      if (!(cause instanceof JudgeValidationError)) throw cause;
      const error: JudgeFailure = { stage: cause.stage, message: cause.message };
      attempts.push({ valid: false, error, durationMs, usage });
      if (invalidRetriesRemaining-- <= 0) return { ...result, ok: false, error };
    }
  }
}
