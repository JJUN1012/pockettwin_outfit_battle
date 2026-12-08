import { BlockedReason, FinishReason } from "@google/genai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../../battle-contract.json";
import { OUTFITS } from "../../../data/outfits";
import { THEMES } from "../../../data/themes";
import { createJudgeProvider, judgeOutfit } from "../client";
import { readOutfitImage } from "../image";

const theme = THEMES[0];
const outfit = OUTFITS[0];
const sample = contract.modelCalls[0].output;
const testKey = "gemini-local-test";
const fetch = vi.fn<typeof globalThis.fetch>();

function response(outfitId = outfit.outfitId, finishReason = FinishReason.STOP) {
  const json = JSON.stringify({ ...sample, outfitId });
  return Response.json({
    candidates: [{
      finishReason,
      content: { role: "model", parts: [
        { text: json.slice(0, 10) },
        { text: "private model reasoning", thought: true },
        { text: json.slice(10) },
      ] },
    }],
    usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 50, thoughtsTokenCount: 12 },
  });
}

function apiError(status: number) {
  return Response.json({ error: { code: status, message: "Request rejected" } }, { status });
}

beforeEach(() => {
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("JUDGE_PROVIDER", undefined);
  vi.stubEnv("GEMINI_API_KEY", testKey);
  vi.stubEnv("GEMINI_MODEL", undefined);
  vi.stubEnv("GEMINI_THINKING_LEVEL", undefined);
  vi.stubEnv("GEMINI_MEDIA_RESOLUTION", undefined);
  vi.stubEnv("ANTHROPIC_API_KEY", undefined);
  vi.stubEnv("ANTHROPIC_EFFORT", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("judgeOutfit with a mocked Gemini transport", () => {
  it.each(OUTFITS)("sends the processed image and scoring rules for $outfitId", async (outfit) => {
    fetch.mockResolvedValueOnce(response(outfit.outfitId));
    const items = ["응원봉"];
    const result = await judgeOutfit(theme, { ...outfit, items }, { random: () => 0.5 });
    expect(result).toMatchObject({
      ok: true,
      provider: "gemini",
      model: "gemini-3.8-flash",
      score: { outfitId: outfit.outfitId, themeReference: 47, total: 433 },
      attempts: [{ valid: true, usage: { inputTokens: 100, outputTokens: 62 } }],
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = fetch.mock.calls[0];
    expect(new URL(String(url)).pathname).toMatch(/\/models\/gemini-3\.8-flash:generateContent$/);
    expect(request?.method).toBe("POST");
    expect(new Headers(request?.headers).get("x-goog-api-key")).toBe(testKey);
    const body = JSON.parse(String(request?.body));
    const scoreSchema = { type: "integer", minimum: 0, maximum: 50 };
    expect(body.generationConfig).toMatchObject({
      responseMimeType: "application/json",
      responseJsonSchema: {
        type: "object",
        additionalProperties: false,
        required: ["outfitId", "scores"],
        properties: {
          outfitId: { type: "string" },
          scores: {
            type: "object",
            additionalProperties: false,
            required: ["theme", "artist", "design", "story", "impact"],
            properties: { theme: scoreSchema, artist: scoreSchema, design: scoreSchema, story: scoreSchema, impact: scoreSchema },
          },
        },
      },
      maxOutputTokens: 16_000,
      thinkingConfig: { thinkingLevel: "LOW" },
      mediaResolution: "MEDIA_RESOLUTION_MEDIUM",
    });
    expect(body.generationConfig.responseJsonSchema).not.toHaveProperty("$schema");

    expect(body.contents).toHaveLength(1);
    const [{ role, parts }] = body.contents;
    expect(role).toBe("user");
    expect(parts).toHaveLength(2);
    const [image, prompt] = parts;
    expect(image).toEqual({ inlineData: {
      mimeType: "image/jpeg",
      data: (await readOutfitImage(outfit.imageRef)).base64,
    } });
    expect(prompt.text).toContain(JSON.stringify({ theme, outfitId: outfit.outfitId, items }));
    expect(prompt.text).toContain("두 캐릭터를 한 쌍으로 보고 하나의 코디로 평가");
    expect(prompt.text).toContain("심사평과 점수 근거는 생성하지 않는다");
    expect(prompt.text).toContain("0~50점 척도");
  });

  it("sends GEMINI_MODEL when configured", async () => {
    vi.stubEnv("JUDGE_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_MODEL", "gemini-custom-test");
    fetch.mockResolvedValueOnce(response());

    expect(await judgeOutfit(theme, outfit)).toMatchObject({ ok: true, model: "gemini-custom-test" });
    expect(new URL(String(fetch.mock.calls[0][0])).pathname).toMatch(/\/models\/gemini-custom-test:generateContent$/);
  });

  it.each([
    { thinking: "MINIMAL", media: "HIGH", thinkingLevel: "MINIMAL", mediaResolution: "HIGH" },
    { thinking: "", media: "", thinkingLevel: "LOW", mediaResolution: "MEDIUM" },
    { thinking: "  ", media: "  ", thinkingLevel: "LOW", mediaResolution: "MEDIUM" },
    { thinking: " MEDIUM ", media: " LOW ", thinkingLevel: "MEDIUM", mediaResolution: "LOW" },
  ])("sends Gemini settings for thinking '$thinking' and media '$media'", async ({
    thinking, media, thinkingLevel, mediaResolution,
  }) => {
    vi.stubEnv("GEMINI_THINKING_LEVEL", thinking);
    vi.stubEnv("GEMINI_MEDIA_RESOLUTION", media);
    const provider = createJudgeProvider();
    fetch.mockResolvedValueOnce(response());

    expect(await judgeOutfit(theme, outfit, { provider })).toMatchObject({ ok: true });
    expect(provider.settings).toEqual({ thinkingLevel, mediaResolution });
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).generationConfig).toMatchObject({
      thinkingConfig: { thinkingLevel },
      mediaResolution: `MEDIA_RESOLUTION_${mediaResolution}`,
    });
  });

  it("retries a MAX_TOKENS response as invalid", async () => {
    fetch.mockResolvedValueOnce(response(outfit.outfitId, FinishReason.MAX_TOKENS));
    fetch.mockResolvedValueOnce(response());
    const sleep = vi.fn(async () => {});

    expect(await judgeOutfit(theme, outfit, { sleep })).toMatchObject({
      ok: true,
      attempts: [
        { valid: false, error: { stage: "stop_reason", message: "Model stopped with max_tokens." } },
        { valid: true },
      ],
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sleep).not.toHaveBeenCalled();
  });

  it.each([
    ["a safety finish reason", { candidates: [{ finishReason: FinishReason.SAFETY }] }],
    ["blocked prompt feedback", { promptFeedback: { blockReason: BlockedReason.SAFETY } }],
  ])("reports a refusal after exhausting retries for %s", async (_, body) => {
    fetch.mockImplementation(async () => Response.json(body));
    expect(await judgeOutfit(theme, outfit)).toMatchObject({
      ok: false,
      error: { stage: "refusal" },
      attempts: Array.from({ length: 3 }, () => ({ valid: false, usage: { inputTokens: 0, outputTokens: 0 } })),
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("forwards cancellation to the Gemini SDK request", async () => {
    const controller = new AbortController();
    const requestStarted = Promise.withResolvers<AbortSignal | null | undefined>();
    fetch.mockImplementationOnce(async (_url, request) => {
      const signal = request?.signal;
      requestStarted.resolve(signal);
      return new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason), { once: true }));
    });

    const judging = judgeOutfit(theme, outfit, { signal: controller.signal });
    const sdkSignal = await requestStarted.promise;
    controller.abort();
    expect(sdkSignal?.aborted).toBe(true);
    expect(await judging).toMatchObject({ ok: false, error: { stage: "aborted", retryable: true } });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each([
    ["no candidate", { candidates: [] }, "unknown"],
    ["an unrecognized finish reason", { candidates: [{ finishReason: "UNRECOGNIZED_REASON" }] }, "UNRECOGNIZED_REASON"],
  ])("reports an invalid stop reason for %s", async (_, body, reason) => {
    fetch.mockResolvedValueOnce(Response.json(body));
    expect(await judgeOutfit(theme, outfit, { retry: false })).toMatchObject({
      ok: false,
      error: { stage: "stop_reason", message: `Model stopped with ${reason}.` },
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("retries 503 and 429 with backoff and reports every request", async () => {
    const rateLimitBody = {
      error: {
        code: 429,
        status: "RESOURCE_EXHAUSTED",
        message: "Quota exceeded",
        details: [{
          "@type": "type.googleapis.com/google.rpc.QuotaFailure",
          violations: [{ quotaId: "GenerateContentRequestsPerMinute" }],
        }],
      },
    };
    fetch.mockResolvedValueOnce(apiError(503));
    fetch.mockResolvedValueOnce(Response.json(rateLimitBody, { status: 429 }));
    fetch.mockResolvedValueOnce(response());
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});

    expect(await judgeOutfit(theme, outfit, { sleep })).toMatchObject({
      ok: true,
      attempts: [
        { valid: false, error: { stage: "api", status: 503, message: "Gemini request failed (HTTP 503)." } },
        { valid: false, error: {
          stage: "api",
          status: 429,
          message: "Gemini request failed (HTTP 429).",
          detail: JSON.stringify(rateLimitBody),
        } },
        { valid: true },
      ],
    });
    expect(sleep.mock.calls).toEqual([[1_000], [2_000]]);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it.each([
    { quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier", message: "Quota exceeded", retryable: false },
    { quotaId: "GenerateRequestsPerMinutePerProjectPerModel-FreeTier", message: "Quota exceeded", retryable: true },
    { message: "You have insufficient credits", retryable: false },
    { message: "Your billing limit has been reached", retryable: false },
    { message: "Quota exceeded, please check your plan and billing details", retryable: true },
    { message: "Request rejected", retryable: true },
  ])("classifies Gemini 429 ($quotaId $message) as retryable=$retryable", async ({ quotaId, message, retryable }) => {
    const details = quotaId ? [{
      "@type": "type.googleapis.com/google.rpc.QuotaFailure",
      violations: [{ quotaId }],
    }] : undefined;
    fetch.mockResolvedValueOnce(Response.json({
      error: { code: 429, status: "RESOURCE_EXHAUSTED", message, details },
    }, { status: 429 }));
    fetch.mockResolvedValueOnce(response());
    const sleep = vi.fn(async () => {});

    const result = await judgeOutfit(theme, outfit, { sleep });
    expect(result.ok).toBe(retryable);
    expect(result.attempts[0]).toMatchObject({ valid: false, error: { stage: "api", status: 429, retryable } });
    expect(fetch).toHaveBeenCalledTimes(retryable ? 2 : 1);
    expect(sleep).toHaveBeenCalledTimes(retryable ? 1 : 0);
  });

  it("does not retry HTTP 400 or expose the API key", async () => {
    fetch.mockResolvedValueOnce(Response.json({ error: { message: testKey } }, { status: 400 }));
    const sleep = vi.fn(async () => {});

    expect(await judgeOutfit(theme, outfit, { sleep })).toMatchObject({
      ok: false,
      error: {
        stage: "api",
        status: 400,
        message: "Gemini request failed (HTTP 400).",
        detail: '{"error":{"message":"[REDACTED]"}}',
      },
    });
    expect(sleep).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("redacts query keys before limiting the detail to 1000 characters", async () => {
    const message = `Rejected https://example.test/?key=first-secret&other=1&key=second-secret ${"x".repeat(1_000)}`;
    fetch.mockResolvedValueOnce(Response.json({ error: { message } }, { status: 400 }));

    const result = await judgeOutfit(theme, outfit);

    expect(result).toMatchObject({
      ok: false,
      attempts: [{ valid: false, error: {
        detail: JSON.stringify({ error: {
          message: `Rejected https://example.test/?key=[REDACTED]&other=1&key=[REDACTED] ${"x".repeat(1_000)}`,
        } }).slice(0, 1_000),
      } }],
    });
  });

  it("makes one HTTP request on 503 in single-call mode", async () => {
    fetch.mockImplementation(async () => apiError(503));
    expect(await judgeOutfit(theme, outfit, { retry: false })).toMatchObject({
      ok: false,
      error: { stage: "api", status: 503, message: "Gemini request failed (HTTP 503)." },
      attempts: [{ valid: false }],
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      failure: new TypeError("fetch failed", { cause: { code: "ECONNRESET", message: "Connection reset" } }),
      detail: "TypeError: fetch failed (cause: ECONNRESET: Connection reset)",
    },
    {
      failure: new DOMException("The request was aborted", "AbortError"),
      detail: "AbortError: The request was aborted (request timed out)",
    },
    {
      failure: new DOMException("The operation timed out", "TimeoutError"),
      detail: "TimeoutError: The operation timed out",
    },
  ])("retries a statusless transport failure ($failure.name)", async ({ failure, detail }) => {
    fetch.mockRejectedValueOnce(failure);
    fetch.mockResolvedValueOnce(response());
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});

    expect(await judgeOutfit(theme, outfit, { sleep })).toMatchObject({
      ok: true,
      attempts: [
        { valid: false, error: { stage: "api", status: undefined, message: "Gemini request failed.", detail } },
        { valid: true },
      ],
    });
    expect(sleep.mock.calls).toEqual([[1_000]]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("judge provider selection", () => {
  it.each([undefined, "", "  "])("defaults to Gemini when JUDGE_PROVIDER is %j", (name) => {
    vi.stubEnv("JUDGE_PROVIDER", name);
    expect(createJudgeProvider()).toMatchObject({
      name: "gemini", model: "gemini-3.8-flash", settings: { thinkingLevel: "LOW", mediaResolution: "MEDIUM" },
    });
  });

  it.each([
    ["GEMINI_THINKING_LEVEL", "XHIGH"],
    ["GEMINI_THINKING_LEVEL", "medium"],
    ["GEMINI_MEDIA_RESOLUTION", "MEDIA_RESOLUTION_LOW"],
    ["GEMINI_MEDIA_RESOLUTION", "low"],
  ])("rejects an invalid %s when creating the provider", (name, value) => {
    vi.stubEnv(name, value);
    expect(createJudgeProvider).toThrow(`Invalid ${name} "${value}".`);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("selects Anthropic explicitly", () => {
    vi.stubEnv("JUDGE_PROVIDER", "anthropic");
    vi.stubEnv("ANTHROPIC_API_KEY", "anthropic-local-test");
    expect(createJudgeProvider()).toMatchObject({ name: "anthropic", model: "claude-opus-5-5" });
  });

  it("rejects an unknown selection without echoing it", () => {
    vi.stubEnv("JUDGE_PROVIDER", testKey);
    expect(() => createJudgeProvider()).toThrow(new Error("JUDGE_PROVIDER must be gemini, anthropic, openai, or mock."));
  });

  it.each([
    ["gemini", "GEMINI_API_KEY"],
    ["anthropic", "ANTHROPIC_API_KEY"],
  ])("reports only the key name when %s is missing its key", (name, keyName) => {
    vi.stubEnv("JUDGE_PROVIDER", name);
    vi.stubEnv(keyName, " ");
    expect(() => createJudgeProvider()).toThrow(new Error(`Set ${keyName} in .env.local or the environment.`));
  });
});
