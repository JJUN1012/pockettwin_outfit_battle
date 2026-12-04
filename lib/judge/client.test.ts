import Anthropic from "@anthropic-ai/sdk";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../battle-contract.json";
import { OUTFITS } from "../../data/outfits";
import { THEMES } from "../../data/themes";
import { judgeOutfit } from "./client";
import { readOutfitImage } from "./image";
import { createAnthropicProvider } from "./providers/anthropic";

const theme = THEMES[0];
const outfit = OUTFITS[0];
const sample = contract.modelCalls[0].output;

function mockProvider() {
  const fetch = vi.fn<typeof globalThis.fetch>();
  const client = new Anthropic({ apiKey: "local-test", fetch });
  return { fetch, provider: createAnthropicProvider({ client }) };
}

function message(overrides: Record<string, unknown> = {}) {
  return Response.json({
    id: "msg_test",
    model: "claude-opus-5-5",
    type: "message",
    role: "assistant",
    stop_reason: "end_turn",
    content: [{ type: "text", text: JSON.stringify(sample) }],
    usage: { input_tokens: 100, output_tokens: 50 },
    ...overrides,
  });
}

describe("judgeOutfit with a mocked Anthropic transport", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_EFFORT", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(OUTFITS)("sends the processed image and scoring rules for $outfitId", async (outfit) => {
    const { provider, fetch } = mockProvider();
    const output = { ...sample, outfitId: outfit.outfitId };
    fetch.mockResolvedValueOnce(message({ content: [{ type: "text", text: JSON.stringify(output) }] }));
    const items = ["응원봉"];
    const result = await judgeOutfit(theme, { ...outfit, items }, { provider, random: () => 0.5 });
    expect(result).toMatchObject({
      ok: true,
      score: { outfitId: outfit.outfitId, themeReference: 44, total: 415 },
      provider: "anthropic",
      model: "claude-opus-5-5",
    });
    expect(provider.settings).toEqual({ effort: "low" });
    expect(fetch).toHaveBeenCalledTimes(1);

    const [url, request] = fetch.mock.calls[0];
    expect(new URL(String(url)).pathname).toBe("/v1/messages");
    expect(new Headers(request?.headers).get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    const body = JSON.parse(String(request?.body));
    expect(body).toMatchObject({
      model: "claude-opus-5-5",
      max_tokens: 16_000,
      fallbacks: "default",
      output_config: {
        effort: "low",
        format: { type: "json_schema", schema: {
          type: "object",
          additionalProperties: false,
          required: ["outfitId", "scores"],
          properties: {
            outfitId: { type: "string" },
            scores: {
              type: "object",
              additionalProperties: false,
              required: ["theme", "artist", "design", "story", "impact"],
            },
          },
        } },
      },
    });
    const { schema } = body.output_config.format;
    const scoreReference = schema.properties.scores.properties.theme.$ref;
    expect(scoreReference).toMatch(/^#\/\$defs\//);
    const scoreSchema = schema.$defs[scoreReference.split("/").at(-1)];
    // Anthropic's SDK expresses unsupported numeric bounds in a description.
    expect(scoreSchema).toEqual({ type: "integer", description: "{minimum: 0, maximum: 50}" });
    expect(schema.properties.scores.properties).toEqual({
      theme: { $ref: scoreReference },
      artist: { $ref: scoreReference },
      design: { $ref: scoreReference },
      story: { $ref: scoreReference },
      impact: { $ref: scoreReference },
    });

    const [{ role, content: [image, prompt] }] = body.messages;
    expect(role).toBe("user");
    expect(image).toEqual({
      type: "image",
      source: {
        type: "base64",
        media_type: "image/jpeg",
        data: (await readOutfitImage(outfit.imageRef)).base64,
      },
    });
    expect(prompt.text).toContain(JSON.stringify({ theme, outfitId: outfit.outfitId, items }));
    expect(prompt.text).toContain("두 캐릭터를 한 쌍으로 보고 하나의 코디로 평가");
    expect(prompt.text).toContain("의상, 소품, 배경, 말풍선, 글자 카드");
    expect(prompt.text).toContain("심사평과 점수 근거는 생성하지 않는다");
    expect(prompt.text).toContain("0~50점 척도");
    expect(prompt.text).toContain("scores에는 theme, artist, design, story, impact의 점수만 넣는다");
    expect(prompt.text).not.toMatch(/themeReference|themeAdjustment|commonScore|individualScore|total/);
  });

  it.each([
    ["medium", "medium"],
    ["", "low"],
    ["  ", "low"],
    [" medium ", "medium"],
  ])("sends ANTHROPIC_EFFORT '%s' as '%s'", async (value, effort) => {
    vi.stubEnv("ANTHROPIC_EFFORT", value);
    const { provider, fetch } = mockProvider();
    fetch.mockResolvedValueOnce(message());

    expect(await judgeOutfit(theme, outfit, { provider })).toMatchObject({ ok: true });
    expect(provider.settings).toEqual({ effort });
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body)).output_config.effort).toBe(effort);
  });

  it.each(["max", "MEDIUM"])("rejects invalid ANTHROPIC_EFFORT '%s' when creating the provider", (value) => {
    vi.stubEnv("ANTHROPIC_EFFORT", value);
    expect(mockProvider).toThrow(`Invalid ANTHROPIC_EFFORT "${value}".`);
  });

  it("retries invalid responses twice with the same request and reports each attempt", async () => {
    const { provider, fetch } = mockProvider();
    fetch.mockResolvedValueOnce(message({ stop_reason: "max_tokens" }));
    fetch.mockResolvedValueOnce(message({
      content: [{ type: "text", text: JSON.stringify({ ...sample, scores: { ...sample.scores, theme: 51 } }) }],
    }));
    fetch.mockResolvedValueOnce(message());

    const random = vi.fn(() => 0);
    const result = await judgeOutfit(theme, outfit, { provider, random });
    expect(result).toMatchObject({
      ok: true,
      score: { outfitId: sample.outfitId, themeReference: 44, total: 414 },
      attempts: [
        { valid: false, error: { stage: "stop_reason" }, usage: { inputTokens: 100, outputTokens: 50 } },
        { valid: false, error: { stage: "range" } },
        { valid: true, total: 414 },
      ],
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(random).toHaveBeenCalledTimes(1);
    expect(new Set(fetch.mock.calls.map(([, request]) => request?.body)).size).toBe(1);
  });

  it("returns a validation error after three invalid attempts", async () => {
    const { provider, fetch } = mockProvider();
    fetch.mockImplementation(async () => message({ stop_reason: "max_tokens" }));
    const result = await judgeOutfit(theme, outfit, { provider });
    expect(result).toMatchObject({ ok: false, error: { stage: "stop_reason", retryable: true } });
    expect(result.attempts).toHaveLength(3);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("makes one request in single-call mode", async () => {
    const { provider, fetch } = mockProvider();
    fetch.mockResolvedValueOnce(message({ stop_reason: "max_tokens" }));
    expect(await judgeOutfit(theme, outfit, { provider, retry: false }))
      .toMatchObject({ ok: false, error: { stage: "stop_reason" } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("reads the final fallback output and reports token usage across model attempts", async () => {
    const { provider, fetch } = mockProvider();
    fetch.mockResolvedValueOnce(message({
      content: [
        { type: "text", text: "{" },
        { type: "fallback" },
        { type: "text", text: JSON.stringify(sample) },
      ],
      usage: {
        input_tokens: 100,
        output_tokens: 50,
        iterations: [
          { type: "message", input_tokens: 120, output_tokens: 5, cache_read_input_tokens: 30 },
          { type: "fallback_message", input_tokens: 100, output_tokens: 50 },
        ],
      },
    }));
    expect(await judgeOutfit(theme, outfit, { provider, random: () => 0.5 })).toMatchObject({
      ok: true,
      score: { outfitId: sample.outfitId, themeReference: 44, total: 415 },
      attempts: [{ valid: true, usage: { inputTokens: 250, outputTokens: 55 } }],
    });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("retries a refusal immediately and can succeed on the next call", async () => {
    const { provider, fetch } = mockProvider();
    const sleep = vi.fn(async () => {});
    fetch.mockResolvedValueOnce(message({ stop_reason: "refusal" }));
    fetch.mockResolvedValueOnce(message());
    expect(await judgeOutfit(theme, outfit, { provider, sleep })).toMatchObject({
      ok: true,
      attempts: [{ valid: false, error: { stage: "refusal", retryable: true } }, { valid: true }],
    });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("retries transient API errors with backoff and records each failed request", async () => {
    const { provider, fetch } = mockProvider();
    const sleep = vi.fn(async (ms: number) => { void ms; });
    fetch.mockResolvedValueOnce(Response.json({ error: { type: "overloaded_error" } }, { status: 529 }));
    fetch.mockResolvedValueOnce(Response.json({
      error: { type: "rate_limit_error", message: "Quota exceeded for local-test" },
    }, { status: 429 }));
    fetch.mockResolvedValueOnce(message());
    expect(await judgeOutfit(theme, outfit, { provider, sleep })).toMatchObject({
      ok: true,
      attempts: [
        { valid: false, error: { stage: "api", message: "Anthropic request failed (HTTP 529)." } },
        { valid: false, error: {
          stage: "api",
          status: 429,
          message: "Anthropic request failed (HTTP 429).",
          detail: expect.stringContaining("Quota exceeded for [REDACTED]"),
        } },
        { valid: true },
      ],
    });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[1_000], [2_000]]);
  });

  it("gives up after two transient API retries", async () => {
    const { provider, fetch } = mockProvider();
    fetch.mockImplementation(async () => Response.json({ error: { type: "overloaded_error" } }, { status: 529 }));
    const result = await judgeOutfit(theme, outfit, { provider, sleep: async () => {} });
    expect(result).toMatchObject({ ok: false, error: { stage: "api", retryable: true } });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it.each([true, false])("shares the retry budget across API and validation failures (third call succeeds: %s)", async (succeeds) => {
    const { provider, fetch } = mockProvider();
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});
    fetch.mockResolvedValueOnce(Response.json({ error: { type: "overloaded_error" } }, { status: 529 }));
    fetch.mockResolvedValueOnce(message({ stop_reason: "max_tokens" }));
    fetch.mockResolvedValueOnce(succeeds
      ? message()
      : Response.json({ error: { type: "overloaded_error" } }, { status: 529 }));
    fetch.mockResolvedValueOnce(message());
    const result = await judgeOutfit(theme, outfit, { provider, sleep });
    expect(result).toMatchObject(succeeds ? { ok: true } : { ok: false, error: { stage: "api", retryable: true } });
    expect(result.attempts.map((attempt) => attempt.valid ? "success" : attempt.error.stage))
      .toEqual(["api", "stop_reason", succeeds ? "success" : "api"]);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sleep.mock.calls).toEqual([[1_000]]);
  });

  it("stops during backoff without making another request", async () => {
    const { provider, fetch } = mockProvider();
    const controller = new AbortController();
    const backoffStarted = Promise.withResolvers<void>();
    fetch.mockResolvedValueOnce(Response.json({ error: { type: "overloaded_error" } }, { status: 529 }));

    const judging = judgeOutfit(theme, outfit, {
      provider,
      signal: controller.signal,
      sleep: async () => {
        backoffStarted.resolve();
        return new Promise<never>(() => {});
      },
    });
    await backoffStarted.promise;
    controller.abort();
    expect(await judging).toMatchObject({ ok: false, error: { stage: "aborted", retryable: true } });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("forwards cancellation to the Anthropic SDK request", async () => {
    const { provider, fetch } = mockProvider();
    const controller = new AbortController();
    const requestStarted = Promise.withResolvers<AbortSignal | null | undefined>();
    fetch.mockImplementationOnce(async (_url, request) => {
      const signal = request?.signal;
      requestStarted.resolve(signal);
      return new Promise((_, reject) => signal?.addEventListener("abort", () => reject(signal.reason), { once: true }));
    });

    const judging = judgeOutfit(theme, outfit, { provider, signal: controller.signal });
    const sdkSignal = await requestStarted.promise;
    controller.abort();
    expect(sdkSignal?.aborted).toBe(true);
    expect(await judging).toMatchObject({ ok: false, error: { stage: "aborted", retryable: true } });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("does not retry non-transient API errors", async () => {
    const { provider, fetch } = mockProvider();
    fetch.mockResolvedValueOnce(Response.json({ error: { type: "invalid_request_error" } }, { status: 400 }));
    expect(await judgeOutfit(theme, outfit, { provider, sleep: async () => {} }))
      .toMatchObject({
        ok: false,
        error: { stage: "api", message: "Anthropic request failed (HTTP 400).", retryable: false },
      });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("makes one request in single-call mode even on a transient API error", async () => {
    const { provider, fetch } = mockProvider();
    fetch.mockResolvedValueOnce(Response.json({ error: { type: "overloaded_error" } }, { status: 529 }));
    expect(await judgeOutfit(theme, outfit, { provider, retry: false }))
      .toMatchObject({ ok: false, error: { stage: "api" } });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("returns an image error before making an API request", async () => {
    const { provider, fetch } = mockProvider();
    expect(await judgeOutfit(theme, { ...outfit, imageRef: "outfits/missing.png" }, { provider }))
      .toMatchObject({ ok: false, error: { stage: "image", retryable: false }, attempts: [] });
    expect(fetch).not.toHaveBeenCalled();
  });
});
