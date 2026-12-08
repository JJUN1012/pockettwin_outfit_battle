import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../../battle-contract.json";
import { findOutfit } from "../../../data/outfits";
import { createJudgeProvider, judgeOutfit } from "../client";
import { judgeOutputSchema } from "../schema";
import { createMockProvider } from "./mock";
import type { JudgeProvider } from "./types";

const fallbackInput: Parameters<JudgeProvider["call"]>[0] = {
  outfitId: "outfit-99",
  image: { mediaType: "image/png", base64: "" },
  prompt: "",
  signal: new AbortController().signal,
};

describe("mock judge provider", () => {
  beforeEach(() => {
    vi.stubEnv("JUDGE_PROVIDER", "mock");
    vi.stubEnv("GEMINI_API_KEY", undefined);
    vi.stubEnv("ANTHROPIC_API_KEY", undefined);
    vi.stubEnv("OPENAI_API_KEY", undefined);
    vi.stubEnv("MOCK_JUDGE_DELAY_MS", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it.each([undefined, "", "  "])("selects mock with no API keys and a delay of %j", (delay) => {
    vi.stubEnv("MOCK_JUDGE_DELAY_MS", delay);
    expect(createJudgeProvider()).toMatchObject({
      name: "mock",
      model: "battle-contract-sample",
      settings: { delayMs: 0 },
    });
  });

  it("reproduces the sample total through judgeOutfit", async () => {
    const fetch = vi.fn().mockRejectedValue(new Error("Unexpected network call"));
    vi.stubGlobal("fetch", fetch);
    const sampleId = "outfit-01";
    const outfit = findOutfit(sampleId);
    const sample = contract.modelCalls.find(({ output }) => output.outfitId === sampleId)?.output;
    const ranking = contract.uiResponse.rankings.find(({ outfitId }) => outfitId === sampleId);
    const themeReview = ranking?.reviews.find(({ judgeId }) => judgeId === "theme");
    if (!outfit || !sample || !ranking || !themeReview) throw new Error("Missing outfit-01 sample.");

    const result = await judgeOutfit(contract.uiResponse.theme, outfit, {
      random: () => (themeReview.themeAdjustment + 1.5) / 3,
    });

    expect(result).toMatchObject({
      ok: true,
      provider: "mock",
      score: {
        outfitId: sample.outfitId,
        themeReference: ranking.themeReference,
        reviews: ranking.reviews,
        total: ranking.total,
      },
      attempts: [{ valid: true, usage: { inputTokens: 0, outputTokens: 0 } }],
    });
    expect(result).toHaveProperty("score.reviews.length", 5);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("returns the same valid fallback scores on consecutive calls", async () => {
    const provider = createMockProvider();
    const response = await provider.call(fallbackInput);
    expect(await provider.call(fallbackInput)).toEqual(response);
    expect(response).toMatchObject({
      stopReason: "end_turn",
      usage: { inputTokens: 0, outputTokens: 0 },
    });

    const { outfitId, scores } = judgeOutputSchema.parse(JSON.parse(response.text));
    expect(outfitId).toBe(fallbackInput.outfitId);
    for (const score of Object.values(scores)) {
      expect(score).toBeGreaterThanOrEqual(20);
      expect(score).toBeLessThanOrEqual(45);
    }
  });

  it.each(["-1", "abc", "1.5"])("rejects an invalid delay of %j when created", (delay) => {
    vi.stubEnv("MOCK_JUDGE_DELAY_MS", delay);
    expect(createMockProvider).toThrow("MOCK_JUDGE_DELAY_MS must be a non-negative integer.");
  });

  it.each([
    [" 25 ", 25],
    ["2147483648", 2_147_483_648],
  ])("waits for the configured delay of %j", async (delay, delayMs) => {
    vi.useFakeTimers();
    vi.stubEnv("MOCK_JUDGE_DELAY_MS", delay);
    const provider = createMockProvider();
    const complete = vi.fn();
    void provider.call(fallbackInput).then(complete);

    expect(provider.settings).toEqual({ delayMs });
    await vi.advanceTimersByTimeAsync(delayMs - 1);
    expect(complete).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(complete).toHaveBeenCalledOnce();
  });

  it("interrupts a pending mock delay and clears the timer", async () => {
    vi.useFakeTimers();
    vi.stubEnv("MOCK_JUDGE_DELAY_MS", "1000");
    const controller = new AbortController();
    const response = createMockProvider().call({ ...fallbackInput, signal: controller.signal });

    expect(vi.getTimerCount()).toBe(1);
    controller.abort();
    await expect(response).rejects.toMatchObject({ name: "AbortError" });
    expect(vi.getTimerCount()).toBe(0);
  });
});
