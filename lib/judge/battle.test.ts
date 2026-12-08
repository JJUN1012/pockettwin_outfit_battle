import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../battle-contract.json";
import type { Outfit } from "../../data/outfits";
import { runBattle } from "./battle";
import { ProviderApiError, type JudgeProvider } from "./providers/types";

vi.mock("./image", () => ({
  readOutfitImage: async () => ({ mediaType: "image/jpeg", base64: "test-image" }),
}));

const theme = contract.uiResponse.theme;
const outfits: Outfit[] = contract.uiRequest.outfitIds.map((outfitId) => ({ outfitId, imageRef: "test.png" }));
const refusal = { stopReason: "refusal", text: "" };

function success(outfitId: string, score = 30) {
  return {
    stopReason: "end_turn",
    text: JSON.stringify({ outfitId, scores: { theme: score, artist: score, design: score, story: score, impact: score } }),
    usage: { inputTokens: 100, outputTokens: 40 },
  };
}

function mockProvider() {
  const call = vi.fn<JudgeProvider["call"]>(async ({ outfitId }) => success(outfitId));
  const provider: JudgeProvider = { name: "mock", model: "test", settings: {}, call };
  return { provider, call };
}

describe("runBattle", () => {
  beforeEach(() => {
    vi.stubEnv("JUDGE_BATTLE_TIMEOUT_MS", undefined);
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("ranks eight successes by total and breaks display ties by outfit ID", async () => {
    const { provider, call } = mockProvider();
    call.mockImplementation(async ({ outfitId }) => {
      const score = outfitId === "outfit-08" ? 40 : outfitId === "outfit-01" ? 20 : 30;
      return success(outfitId, score);
    });

    const result = await runBattle(theme, [...outfits].reverse(), { provider, random: () => 0.5 });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("Expected a successful battle");
    expect(result.theme).toEqual({ id: theme.id, title: theme.title });
    expect(result.rankings.map(({ outfitId, rank }) => [outfitId, rank])).toEqual([
      ["outfit-08", 1],
      ...outfits.slice(1, -1).map(({ outfitId }) => [outfitId, 2]),
      ["outfit-01", 8],
    ]);
    expect(result.rankings.every((ranked) => !("fallback" in ranked))).toBe(true);
    expect(call).toHaveBeenCalledTimes(8);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("warns once about placeholder outfits and still judges every entry with a non-mock provider", async () => {
    const { provider, call } = mockProvider();
    const entries: Outfit[] = [outfits[0], ...outfits.slice(1, 3).map((outfit) => ({ ...outfit, placeholder: true as const }))];

    const result = await runBattle(theme, entries, { provider: { ...provider, name: "openai" } });

    expect(result).toMatchObject({ ok: true, rankings: expect.any(Array) });
    expect(call).toHaveBeenCalledTimes(entries.length);
    expect(console.warn).toHaveBeenCalledExactlyOnceWith(JSON.stringify({
      event: "placeholder_outfits",
      outfitIds: ["outfit-02", "outfit-03"],
    }));
  });

  it("retries invalid scores, then averages the seven successes with zero theme adjustment", async () => {
    const { provider, call } = mockProvider();
    const random = vi.fn();
    for (const entry of contract.uiResponse.rankings) {
      if (entry.outfitId !== "outfit-06") {
        random.mockReturnValueOnce((entry.reviews[0].themeAdjustment + 1.5) / 3);
      }
    }
    call.mockImplementation(async ({ outfitId }) =>
      outfitId === "outfit-06"
        ? success(outfitId, 51)
        : {
          stopReason: "end_turn",
          text: JSON.stringify(contract.modelCalls.find(({ output }) => output.outfitId === outfitId)?.output),
        },
    );
    const rankedOutfits = contract.uiResponse.rankings.map(({ outfitId }) => ({ outfitId, imageRef: "test.png" }));

    const result = await runBattle(theme, rankedOutfits, { provider, random, concurrency: 1 });
    expect(result).toEqual({ ok: true, ...contract.uiResponseWithFallback });
    expect(call.mock.calls.filter(([{ outfitId }]) => outfitId === "outfit-06")).toHaveLength(3);
    expect(random).toHaveBeenCalledTimes(7);
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining(
      '"attempts":3,"ok":false,"stage":"range","inputTokens":300,"outputTokens":120',
    ));
    expect(console.warn).toHaveBeenCalledExactlyOnceWith(JSON.stringify({
      event: "average_fallback",
      themeId: "late-mage",
      outfitId: "outfit-06",
      failure: { stage: "range", attempts: 3 },
      averagedScores: { theme: 46, artist: 37, design: 36, story: 42, impact: 36 },
      sourceOutfitIds: ["outfit-01", "outfit-02", "outfit-03", "outfit-04", "outfit-05", "outfit-07", "outfit-08"],
      total: 427,
    }));
  });

  it("averages the seven curved theme scores without applying the curve again", async () => {
    const { provider, call } = mockProvider();
    call.mockImplementation(async ({ outfitId }) => {
      if (outfitId === "outfit-08") return refusal;
      return success(outfitId, outfitId <= "outfit-04" ? 20 : 40);
    });

    const result = await runBattle(theme, outfits, { provider, random: () => 0.5 });
    if (!result.ok) throw new Error("Expected a successful battle");
    const successful = result.rankings.filter(({ fallback }) => !fallback);
    expect(successful).toHaveLength(7);
    // Averaging curved scores 19 and 45 gives 30. Curving that mean gives 37, and curving the raw-score mean (29) gives 36.
    expect(result.rankings.find(({ fallback }) => fallback === "average")).toMatchObject({
      outfitId: "outfit-08",
      themeReference: 30,
    });
  });

  it("cancels after two outfit failures and returns their IDs in ascending order", async () => {
    const { provider, call } = mockProvider();
    call.mockResolvedValue(refusal);

    expect(await runBattle(theme, [...outfits].reverse(), { provider, concurrency: 1 })).toEqual({
      ok: false,
      reason: "multiple_failures",
      failedOutfitIds: ["outfit-07", "outfit-08"],
    });
    expect(call).toHaveBeenCalledTimes(6);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("stops scheduling after a non-transient API error and skips the retry", async () => {
    const { provider, call } = mockProvider();
    call.mockRejectedValueOnce(new ProviderApiError("OpenAI", false, 401, "Invalid credentials", null));

    expect(await runBattle(theme, outfits, { provider, concurrency: 1 })).toEqual({
      ok: false,
      reason: "unrecoverable",
      failedOutfitIds: ["outfit-01"],
    });
    expect(call).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ outfitId: "outfit-01" }));
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("treats an exhausted transient API error as eligible for averaging", async () => {
    vi.useFakeTimers();
    const { provider, call } = mockProvider();
    call.mockImplementation(async ({ outfitId }) => {
      if (outfitId === "outfit-01") throw new ProviderApiError("OpenAI", true, 503, "Unavailable", null);
      return success(outfitId);
    });

    const battle = runBattle(theme, outfits, { provider });
    await vi.runAllTimersAsync();
    expect(await battle).toMatchObject({
      ok: true,
      rankings: expect.arrayContaining([expect.objectContaining({ outfitId: "outfit-01", fallback: "average" })]),
    });
    expect(call.mock.calls.filter(([{ outfitId }]) => outfitId === "outfit-01")).toHaveLength(3);
  });

  it("aborts in-flight calls after two failures even if the provider never settles", async () => {
    vi.useFakeTimers();
    const { provider, call } = mockProvider();
    const onAbort = vi.fn();
    call.mockImplementation(async ({ outfitId, signal }) => {
      if (outfitId === "outfit-01" || outfitId === "outfit-02") return refusal;
      signal.addEventListener("abort", () => onAbort(), { once: true });
      return new Promise<never>(() => {});
    });

    const onComplete = vi.fn();
    const battle = runBattle(theme, outfits, { provider }).then(onComplete);
    await vi.advanceTimersByTimeAsync(0);
    expect(onComplete).toHaveBeenCalledExactlyOnceWith({
      ok: false,
      reason: "multiple_failures",
      failedOutfitIds: ["outfit-01", "outfit-02"],
    });
    await battle;
    expect(onAbort).toHaveBeenCalledTimes(2);
    expect(call).toHaveBeenCalledTimes(8);
    expect(new Set(call.mock.calls.map(([{ outfitId }]) => outfitId))).toEqual(
      new Set(outfits.slice(0, 4).map(({ outfitId }) => outfitId)),
    );
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fills a single outfit that misses the deadline with average scores", async () => {
    vi.useFakeTimers();
    vi.stubEnv("JUDGE_BATTLE_TIMEOUT_MS", "25");
    const { provider, call } = mockProvider();
    call.mockImplementation(async ({ outfitId }) => {
      if (outfitId === "outfit-01") return new Promise<never>(() => {});
      return success(outfitId);
    });

    const battle = runBattle(theme, outfits, { provider, random: () => 0.5 });
    await vi.advanceTimersByTimeAsync(25);
    expect(await battle).toMatchObject({
      ok: true,
      rankings: expect.arrayContaining([expect.objectContaining({ outfitId: "outfit-01", fallback: "average" })]),
    });
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining('"stage":"aborted","attempts":1'));
  });

  it.each([4, 1])("counts active and queued outfits that miss the deadline (concurrency %i)", async (concurrency) => {
    vi.useFakeTimers();
    const { provider, call } = mockProvider();
    call.mockImplementation(async ({ outfitId }) => {
      if (outfitId >= "outfit-07") return new Promise<never>(() => {});
      return success(outfitId);
    });

    const battle = runBattle(theme, outfits, { provider, concurrency, timeoutMs: 25 });
    await vi.advanceTimersByTimeAsync(25);
    expect(await battle).toEqual({
      ok: false,
      reason: "multiple_failures",
      failedOutfitIds: ["outfit-07", "outfit-08"],
    });
    expect(call).toHaveBeenCalledTimes(concurrency === 1 ? 7 : 8);
  });

  it("rejects an invalid timeout before starting a provider call", async () => {
    vi.stubEnv("JUDGE_BATTLE_TIMEOUT_MS", "invalid");
    const { provider, call } = mockProvider();
    await expect(runBattle(theme, outfits, { provider })).rejects.toThrow("JUDGE_BATTLE_TIMEOUT_MS");
    expect(call).not.toHaveBeenCalled();
  });

  it.each([[2, 2], [undefined, 4], [8, 4]])("limits concurrency %s to %s active calls", async (concurrency, limit) => {
    const { provider, call } = mockProvider();
    const release = Promise.withResolvers<void>();
    let active = 0;
    let peak = 0;
    call.mockImplementation(async ({ outfitId }) => {
      active++;
      peak = Math.max(peak, active);
      await release.promise;
      active--;
      return success(outfitId);
    });

    const battle = runBattle(theme, outfits, { provider, concurrency });
    try {
      await vi.waitFor(() => expect(call).toHaveBeenCalledTimes(limit));
    } finally {
      release.resolve();
      await battle;
    }
    expect(peak).toBe(limit);
    expect(call).toHaveBeenCalledTimes(8);
  });
});
