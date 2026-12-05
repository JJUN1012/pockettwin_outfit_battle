import { ApiError, FinishReason, GoogleGenAI, MediaResolution, ThinkingLevel, type GenerateContentResponse } from "@google/genai";
import { z } from "zod";
import { judgeOutputSchema } from "../schema";
import { ProviderApiError, type JudgeProvider } from "./types";

const DEFAULT_MODEL = "gemini-3.8-flash";
const MEDIA_RESOLUTIONS = {
  LOW: MediaResolution.MEDIA_RESOLUTION_LOW,
  MEDIUM: MediaResolution.MEDIA_RESOLUTION_MEDIUM,
  HIGH: MediaResolution.MEDIA_RESOLUTION_HIGH,
};
const TRANSIENT_STATUSES = new Set([429, 408, 500, 502, 503, 504]);
const REFUSAL_REASONS = new Set<FinishReason>([
  FinishReason.SAFETY,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.BLOCKLIST,
  FinishReason.SPII,
  FinishReason.IMAGE_SAFETY,
  FinishReason.RECITATION,
  FinishReason.IMAGE_PROHIBITED_CONTENT,
  FinishReason.IMAGE_RECITATION,
  FinishReason.ESCALATION,
  FinishReason.PUP_LIMITED_DISABLED,
  FinishReason.MODEL_ARMOR,
]);

const responseJsonSchema = z.toJSONSchema(judgeOutputSchema);
delete responseJsonSchema.$schema;

const errorBodySchema = z.object({
  error: z.object({ message: z.string().optional(), details: z.array(z.unknown()).optional() }),
});
const quotaFailureSchema = z.object({
  "@type": z.literal("type.googleapis.com/google.rpc.QuotaFailure"),
  violations: z.array(z.object({ quotaId: z.string().optional() })),
});
const EXHAUSTED_QUOTA_MESSAGES = [
  /\b(?:insufficient|out of|no remaining) credits?\b/i,
  /\bcredits? (?:balance )?(?:(?:is|are|has been|have been) )?(?:exhausted|depleted)\b/i,
  /\bbilling (?:account )?(?:is disabled|is not enabled|has not been enabled|must be enabled)\b/i,
  /\bbilling (?:quota|limit|cap) (?:has been )?(?:exceeded|exhausted|reached)\b/i,
];

function isExhaustedQuota(apiError: ApiError): boolean {
  // The SDK stores the serialized HTTP response body in ApiError.message.
  let body: unknown;
  try {
    body = JSON.parse(apiError.message);
  } catch {
    return EXHAUSTED_QUOTA_MESSAGES.some((pattern) => pattern.test(apiError.message));
  }
  const parsed = errorBodySchema.safeParse(body);
  if (!parsed.success) return false;

  const { message = "", details = [] } = parsed.data.error;
  return EXHAUSTED_QUOTA_MESSAGES.some((pattern) => pattern.test(message)) || details.some((detail) => {
    const quota = quotaFailureSchema.safeParse(detail);
    return quota.success && quota.data.violations.some(({ quotaId }) => quotaId?.includes("PerDay"));
  });
}

function stopReason(response: GenerateContentResponse): string {
  const reason = response.candidates?.[0]?.finishReason;
  if (response.promptFeedback?.blockReason || (reason && REFUSAL_REASONS.has(reason))) return "refusal";
  if (reason === FinishReason.STOP) return "end_turn";
  if (reason === FinishReason.MAX_TOKENS) return "max_tokens";
  return reason ?? "unknown";
}

function isTransportError(cause: unknown): boolean {
  // Node fetch uses TypeError for network failures. The SDK aborts fetch on timeout.
  return cause instanceof Error && (
    cause.name === "AbortError" || cause.name === "TimeoutError"
    || (cause instanceof TypeError && /^(fetch failed|failed to fetch|terminated)\b/i.test(cause.message))
  );
}

export function createGeminiProvider(): JudgeProvider {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Set GEMINI_API_KEY in .env.local or the environment.");
  }
  const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_MODEL;
  const thinkingLevel = process.env.GEMINI_THINKING_LEVEL?.trim() || ThinkingLevel.LOW;
  if (thinkingLevel !== ThinkingLevel.MINIMAL && thinkingLevel !== ThinkingLevel.LOW
    && thinkingLevel !== ThinkingLevel.MEDIUM && thinkingLevel !== ThinkingLevel.HIGH) {
    throw new Error(`Invalid GEMINI_THINKING_LEVEL ${JSON.stringify(thinkingLevel)}. Use MINIMAL, LOW, MEDIUM, or HIGH.`);
  }
  const mediaResolution = process.env.GEMINI_MEDIA_RESOLUTION?.trim() || "MEDIUM";
  if (mediaResolution !== "LOW" && mediaResolution !== "MEDIUM" && mediaResolution !== "HIGH") {
    throw new Error(`Invalid GEMINI_MEDIA_RESOLUTION ${JSON.stringify(mediaResolution)}. Use LOW, MEDIUM, or HIGH.`);
  }
  const ai = new GoogleGenAI({ apiKey, enterprise: false });

  return {
    name: "gemini",
    model,
    settings: { thinkingLevel, mediaResolution },
    async call({ image, prompt, signal }) {
      let response: GenerateContentResponse;
      try {
        response = await ai.models.generateContent({
          model,
          contents: [{
            role: "user",
            parts: [
              { inlineData: { mimeType: image.mediaType, data: image.base64 } },
              { text: prompt },
            ],
          }],
          config: {
            abortSignal: signal,
            responseMimeType: "application/json",
            responseJsonSchema,
            maxOutputTokens: 16_000,
            thinkingConfig: { thinkingLevel },
            mediaResolution: MEDIA_RESOLUTIONS[mediaResolution],
            httpOptions: { timeout: 120_000, retryOptions: { attempts: 1 } },
          },
        });
      } catch (cause) {
        signal.throwIfAborted();
        const apiError = cause instanceof ApiError ? cause : undefined;
        const status = apiError?.status;
        const transient = apiError
          ? TRANSIENT_STATUSES.has(apiError.status) && !(apiError.status === 429 && isExhaustedQuota(apiError))
          : isTransportError(cause);
        throw new ProviderApiError("Gemini", transient, status, cause, apiKey, image.base64);
      }

      const usage = response.usageMetadata;
      return {
        stopReason: stopReason(response),
        text: response.text ?? "",
        usage: {
          inputTokens: usage?.promptTokenCount ?? 0,
          outputTokens: (usage?.candidatesTokenCount ?? 0) + (usage?.thoughtsTokenCount ?? 0),
        },
      };
    },
  };
}
