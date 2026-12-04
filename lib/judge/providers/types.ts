export type ProviderResponse = {
  stopReason: string;
  text: string;
  usage?: { inputTokens: number; outputTokens: number };
};

export type JudgeImage = {
  mediaType: "image/png" | "image/jpeg";
  base64: string;
};

export interface JudgeProvider {
  name: "gemini" | "anthropic" | "openai";
  model: string;
  settings: Record<string, string>;
  call(input: { image: JudgeImage; prompt: string }): Promise<ProviderResponse>;
}

function formatTransportError(error: Error): string {
  const detail = `${error.name}: ${error.message}`;
  const cause: unknown = error.cause;
  if (typeof cause !== "object" || cause === null) return detail;

  const code = "code" in cause ? cause.code : undefined;
  const message = "message" in cause ? cause.message : undefined;
  const reason = [
    typeof code === "string" || typeof code === "number" ? String(code) : "",
    typeof message === "string" ? message : "",
  ].filter(Boolean).join(": ");
  return reason ? `${detail} (cause: ${reason})` : detail;
}

export class ProviderApiError extends Error {
  readonly detail: string;

  constructor(
    provider: "Gemini" | "Anthropic" | "OpenAI",
    readonly transient: boolean,
    readonly status: number | undefined,
    cause: unknown,
    apiKey: string | null,
  ) {
    super(status === undefined ? `${provider} request failed.` : `${provider} request failed (HTTP ${status}).`);
    this.name = "ProviderApiError";

    let detail = String(cause);
    if (cause instanceof Error) {
      detail = status === undefined ? formatTransportError(cause) : cause.message;
      // Gemini's SDK aborts the request on timeout. This call supplies no caller abort signal.
      if (provider === "Gemini" && status === undefined && cause.name === "AbortError") {
        detail += " (request timed out)";
      }
    }
    detail = detail.replace(/([?&]key=)[^&#\s"'<>`]*/gi, "$1[REDACTED]");
    if (apiKey) detail = detail.replaceAll(apiKey, "[REDACTED]");
    this.detail = detail.slice(0, 1000);
  }
}
