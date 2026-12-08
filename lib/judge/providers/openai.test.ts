import type { Response as OpenAIResponse } from "openai/resources/responses/responses";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../../battle-contract.json";
import { OUTFITS } from "../../../data/outfits";
import { THEMES } from "../../../data/themes";
import { createJudgeProvider, judgeOutfit } from "../client";
import { readOutfitImage } from "../image";
import { buildJudgePrompt } from "../prompt";

const theme = THEMES[0];
const outfit = OUTFITS[0];
const sample = contract.modelCalls[0].output;
const testKey = "openai-local-test";
const fetch = vi.fn<typeof globalThis.fetch>();

function response(overrides: Partial<Pick<OpenAIResponse, "status" | "incomplete_details" | "output">> = {}) {
  return Response.json({
    object: "response",
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(sample) }] }],
    usage: { input_tokens: 100, output_tokens: 50, output_tokens_details: { reasoning_tokens: 12 } },
    ...overrides,
  });
}

function apiError(status: number, error: { message?: string; code?: string; type?: string } = {}) {
  return Response.json({ error }, { status });
}

beforeEach(() => {
  fetch.mockReset();
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("JUDGE_PROVIDER", "openai");
  vi.stubEnv("OPENAI_API_KEY", ` ${testKey} `);
  vi.stubEnv("OPENAI_BASE_URL", "https://openai.example.test/v1");
  vi.stubEnv("OPENAI_MODEL", undefined);
  vi.stubEnv("OPENAI_REASONING_EFFORT", undefined);
  vi.stubEnv("OPENAI_IMAGE_DETAIL", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("judgeOutfit with a mocked OpenAI transport", () => {
  it("sends the processed image and strict scoring schema and records output usage", async () => {
    fetch.mockResolvedValueOnce(response());
    const provider = createJudgeProvider();
    expect(provider).toMatchObject({
      name: "openai",
      model: "gpt-6-luna",
      settings: { reasoningEffort: "medium", imageDetail: "high" },
    });
    expect(await judgeOutfit(theme, outfit, { provider, random: () => 0.5 })).toMatchObject({
      ok: true,
      provider: "openai",
      model: "gpt-6-luna",
      score: { outfitId: sample.outfitId, themeReference: 47, total: 433 },
      attempts: [{ valid: true, usage: { inputTokens: 100, outputTokens: 50 } }],
    });

    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, request] = fetch.mock.calls[0];
    expect(String(url)).toBe("https://openai.example.test/v1/responses");
    expect(request?.method).toBe("POST");
    expect(new Headers(request?.headers).get("authorization")).toBe(`Bearer ${testKey}`);
    const body = JSON.parse(String(request?.body));
    const scoreSchema = { type: "integer", minimum: 0, maximum: 50 };
    expect(body).toMatchObject({
      model: "gpt-6-luna",
      reasoning: { effort: "medium" },
      max_output_tokens: 16_000,
      text: { format: {
        type: "json_schema",
        name: "outfit_score",
        strict: true,
        schema: {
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
      } },
    });
    expect(body.input).toEqual([{
      role: "user",
      content: [
        {
          type: "input_image",
          image_url: `data:image/jpeg;base64,${(await readOutfitImage(outfit.imageRef)).base64}`,
          detail: "high",
        },
        { type: "input_text", text: buildJudgePrompt(theme, outfit) },
      ],
    }]);
  });

  it.each([
    [" gpt-custom-test ", " minimal ", " auto ", "gpt-custom-test", "minimal", "auto"],
    ["", "low", "low", "gpt-6-luna", "low", "low"],
    ["  ", "  ", "  ", "gpt-6-luna", "medium", "high"],
    ["", "", "", "gpt-6-luna", "medium", "high"],
  ])("reads model '%s', effort '%s', and image detail '%s'", async (
    modelEnv, effortEnv, detailEnv, model, reasoningEffort, imageDetail,
  ) => {
    vi.stubEnv("JUDGE_PROVIDER", " openai ");
    vi.stubEnv("OPENAI_MODEL", modelEnv);
    vi.stubEnv("OPENAI_REASONING_EFFORT", effortEnv);
    vi.stubEnv("OPENAI_IMAGE_DETAIL", detailEnv);
    const provider = createJudgeProvider();
    fetch.mockResolvedValueOnce(response());

    expect(provider.settings).toEqual({ reasoningEffort, imageDetail });
    expect(await judgeOutfit(theme, outfit, { provider })).toMatchObject({ ok: true, model });
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
      model,
      reasoning: { effort: reasoningEffort },
      input: [{ content: [{ type: "input_image", detail: imageDetail }, { type: "input_text" }] }],
    });
  });

  it.each([
    ["OPENAI_REASONING_EFFORT", "LOW"],
    ["OPENAI_REASONING_EFFORT", "xhigh"],
    ["OPENAI_IMAGE_DETAIL", "HIGH"],
    ["OPENAI_IMAGE_DETAIL", "original"],
  ])("rejects invalid %s '%s' before making a request", (name, value) => {
    vi.stubEnv(name, value);
    expect(() => createJudgeProvider()).toThrow(`Invalid ${name}.`);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([undefined, " "])("requires an API key when OPENAI_API_KEY is %j", (value) => {
    vi.stubEnv("OPENAI_API_KEY", value);
    expect(() => createJudgeProvider()).toThrow("Set OPENAI_API_KEY in .env.local or the environment.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: "incomplete", incomplete_details: { reason: "max_output_tokens" } }, "max_tokens"],
    [{ status: "failed" }, "failed"],
  ] as const)("handles %j as a validation failure with stop reason %s", async (overrides, reason) => {
    fetch.mockResolvedValueOnce(response({ ...overrides, output: [] }));
    fetch.mockResolvedValueOnce(response());

    expect(await judgeOutfit(theme, outfit)).toMatchObject({
      ok: true,
      attempts: [
        { valid: false, error: { stage: "stop_reason", message: `Model stopped with ${reason}.` } },
        { valid: true },
      ],
    });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["content filtering", () => response({
      status: "incomplete", incomplete_details: { reason: "content_filter" }, output: [],
    })],
    ["refusal content", () => response({ output: [{
      type: "message", id: "msg_test", role: "assistant", status: "completed",
      content: [{ type: "refusal", refusal: "Model refused." }],
    }] })],
  ])("ends with a refusal when all attempts hit %s", async (_, makeResponse) => {
    fetch.mockImplementation(async () => makeResponse());

    expect(await judgeOutfit(theme, outfit)).toMatchObject({
      ok: false,
      error: { stage: "refusal" },
      attempts: Array.from({ length: 3 }, () => ({ valid: false, error: { stage: "refusal" } })),
    });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("forwards cancellation to the OpenAI SDK request", async () => {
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

  it.each([408, 429, 503])("retries HTTP %i through the shared backoff loop", async (status) => {
    fetch.mockResolvedValueOnce(apiError(status, { code: "request_rejected" }));
    fetch.mockResolvedValueOnce(response());
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});

    expect(await judgeOutfit(theme, outfit, { sleep })).toMatchObject({
      ok: true,
      attempts: [{ valid: false, error: { stage: "api", status } }, { valid: true }],
    });
    expect(sleep.mock.calls).toEqual([[1_000]]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("retries a connection error", async () => {
    fetch.mockRejectedValueOnce(new TypeError("fetch failed"));
    fetch.mockResolvedValueOnce(response());
    const sleep = vi.fn<(ms: number) => Promise<void>>(async () => {});

    expect(await judgeOutfit(theme, outfit, { sleep })).toMatchObject({
      ok: true,
      attempts: [{ valid: false, error: { stage: "api", status: undefined } }, { valid: true }],
    });
    expect(sleep.mock.calls).toEqual([[1_000]]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([
    [429, { code: "insufficient_quota" }],
    [429, { type: "insufficient_quota" }],
    [400, {}],
    [401, {}],
    [403, {}],
    [404, {}],
  ])("returns HTTP %i (%j) without a retry and redacts the key", async (status, error) => {
    fetch.mockResolvedValueOnce(apiError(status, { ...error, message: `Rejected key ${testKey}` }));
    const sleep = vi.fn(async () => {});

    expect(await judgeOutfit(theme, outfit, { sleep })).toMatchObject({
      ok: false,
      error: {
        stage: "api",
        status,
        message: `OpenAI request failed (HTTP ${status}).`,
        detail: `${status} Rejected key [REDACTED]`,
      },
      attempts: [{ valid: false, error: { detail: `${status} Rejected key [REDACTED]` } }],
    });
    expect(sleep).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
