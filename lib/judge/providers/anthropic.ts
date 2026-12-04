import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { BetaMessage, BetaUsage } from "@anthropic-ai/sdk/resources/beta/messages";
import { judgeOutputSchema } from "../schema";
import { ProviderApiError, type JudgeProvider } from "./types";

const model = "claude-opus-5-5";
const { type, schema } = zodOutputFormat(judgeOutputSchema);
const format = { type, schema };

function isTransientApiError(cause: unknown): boolean {
  if (cause instanceof Anthropic.NotImplementedError) return false;
  return cause instanceof Anthropic.RateLimitError
    || cause instanceof Anthropic.RequestTimeoutError
    || cause instanceof Anthropic.InternalServerError
    || cause instanceof Anthropic.APIConnectionError;
}

function responseText({ content }: BetaMessage): string {
  let text = "";
  for (const block of content) {
    if (block.type === "fallback") {
      // Each handoff starts a new response. Earlier partial text may be invalid JSON.
      text = "";
    } else if (block.type === "text") {
      text += block.text;
    }
  }
  return text;
}

function tokenUsage(usage: BetaUsage) {
  const iterations = usage.iterations?.length ? usage.iterations : [usage];
  return iterations.reduce(
    (total, entry) => ({
      inputTokens: total.inputTokens + entry.input_tokens
        + (entry.cache_read_input_tokens ?? 0) + (entry.cache_creation_input_tokens ?? 0),
      outputTokens: total.outputTokens + entry.output_tokens,
    }),
    { inputTokens: 0, outputTokens: 0 },
  );
}

export function createAnthropicProvider({ client }: { client?: Anthropic } = {}): JudgeProvider {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!client && !apiKey) {
    throw new Error("Set ANTHROPIC_API_KEY in .env.local or the environment.");
  }
  const effort = process.env.ANTHROPIC_EFFORT?.trim() || "low";
  if (effort !== "low" && effort !== "medium" && effort !== "high") {
    throw new Error(`Invalid ANTHROPIC_EFFORT ${JSON.stringify(effort)}. Use low, medium, or high.`);
  }
  const sdk = client ?? new Anthropic({ apiKey });

  return {
    name: "anthropic",
    model,
    settings: { effort },
    async call({ image, prompt, signal }) {
      let response: BetaMessage;
      try {
        response = await sdk.beta.messages.create({
          model,
          // Adaptive thinking on Opus 5.5 counts toward max_tokens.
          max_tokens: 16_000,
          output_config: { effort, format },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
              { type: "text", text: prompt },
            ],
          }],
        // SDK retries stay off so every request appears in attempts.
        }, { maxRetries: 0, timeout: 120_000, signal });
      } catch (cause) {
        signal.throwIfAborted();
        const status = cause instanceof Anthropic.APIError ? cause.status : undefined;
        throw new ProviderApiError("Anthropic", isTransientApiError(cause), status, cause, sdk.apiKey, image.base64);
      }

      return {
        stopReason: String(response.stop_reason),
        text: responseText(response),
        usage: tokenUsage(response.usage),
      };
    },
  };
}
