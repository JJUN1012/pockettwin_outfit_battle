import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { Response } from "openai/resources/responses/responses";
import { judgeOutputSchema } from "../schema";
import { ProviderApiError, type JudgeProvider } from "./types";

const format = zodTextFormat(judgeOutputSchema, "outfit_score");

function stopReason(response: Response): string {
  if (response.output.some((item) =>
    item.type === "message" && item.content.some((part) => part.type === "refusal"),
  )) return "refusal";

  if (response.status === "completed") return "end_turn";
  if (response.status === "incomplete") {
    if (response.incomplete_details?.reason === "content_filter") return "refusal";
    if (response.incomplete_details?.reason === "max_output_tokens") return "max_tokens";
  }
  return response.status ?? "unknown";
}

function isTransientApiError(cause: unknown): boolean {
  if (!(cause instanceof OpenAI.APIError)) return false;
  if (cause instanceof OpenAI.RateLimitError) {
    return cause.code !== "insufficient_quota" && cause.type !== "insufficient_quota";
  }
  return cause instanceof OpenAI.APIConnectionError
    || cause instanceof OpenAI.InternalServerError
    || cause.status === 408;
}

export function createOpenAIProvider(): JudgeProvider {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Set OPENAI_API_KEY in .env.local or the environment.");
  }
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-6-luna";
  const reasoningEffort = process.env.OPENAI_REASONING_EFFORT?.trim() || "medium";
  if (reasoningEffort !== "minimal" && reasoningEffort !== "low"
    && reasoningEffort !== "medium" && reasoningEffort !== "high") {
    throw new Error("Invalid OPENAI_REASONING_EFFORT. Use minimal, low, medium, or high.");
  }
  const imageDetail = process.env.OPENAI_IMAGE_DETAIL?.trim() || "high";
  if (imageDetail !== "low" && imageDetail !== "high" && imageDetail !== "auto") {
    throw new Error("Invalid OPENAI_IMAGE_DETAIL. Use low, high, or auto.");
  }
  const client = new OpenAI({ apiKey, maxRetries: 0, timeout: 120_000, logLevel: "off" });

  return {
    name: "openai",
    model,
    settings: { reasoningEffort, imageDetail },
    async call({ image, prompt, signal }) {
      let response: Response;
      try {
        response = await client.responses.create({
          model,
          input: [{
            role: "user",
            content: [
              { type: "input_image", image_url: `data:${image.mediaType};base64,${image.base64}`, detail: imageDetail },
              { type: "input_text", text: prompt },
            ],
          }],
          reasoning: { effort: reasoningEffort },
          text: { format },
          max_output_tokens: 16_000,
        }, { signal });
      } catch (cause) {
        signal.throwIfAborted();
        const status = cause instanceof OpenAI.APIError ? cause.status : undefined;
        throw new ProviderApiError("OpenAI", isTransientApiError(cause), status, cause, apiKey, image.base64);
      }

      const usage = response.usage;
      return {
        stopReason: stopReason(response),
        text: response.output_text,
        usage: usage ? {
          inputTokens: usage.input_tokens,
          // Reasoning tokens are already included in output_tokens.
          outputTokens: usage.output_tokens,
        } : undefined,
      };
    },
  };
}
