import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../../battle-contract.json";
import type { Outfit } from "../../../data/outfits";
import { resetBattleLimitsForTests } from "../../../lib/judge/battle-limit";
import { createOpenAIProvider } from "../../../lib/judge/providers/openai";
import { ProviderApiError, type JudgeProvider } from "../../../lib/judge/providers/types";
import { POST } from "./route";

vi.mock("../../../data/outfits", async () => {
  const { default: contract } = await import("../../../battle-contract.json");
  const outfits: Outfit[] = contract.uiRequest.outfitIds.map((outfitId, index) => ({
    outfitId,
    imageRef: index % 2 === 0 ? "outfits/outfit-01.png" : "outfits/outfit-02.png",
  }));
  return {
    OUTFITS: outfits,
    findOutfit: (id: string) => outfits.find(({ outfitId }) => outfitId === id),
  };
});
vi.mock("../../../lib/judge/providers/openai", { spy: true });

const request = contract.uiRequest;
const call = vi.fn<JudgeProvider["call"]>();

function post(body: string, forwardedFor?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (forwardedFor !== undefined) headers.set("x-forwarded-for", forwardedFor);
  return POST(new Request("http://localhost/api/judge", {
    method: "POST",
    headers,
    body,
  }));
}

describe("POST /api/judge", () => {
  beforeEach(() => {
    resetBattleLimitsForTests();
    vi.stubEnv("JUDGE_PROVIDER", "openai");
    vi.stubEnv("JUDGE_BATTLE_TIMEOUT_MS", undefined);
    vi.stubEnv("JUDGE_MAX_CONCURRENT_BATTLES", undefined);
    vi.stubEnv("JUDGE_RATE_LIMIT_PER_HOUR", undefined);
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(createOpenAIProvider).mockReturnValue({ name: "openai", model: "test", settings: {}, call });
    call.mockImplementation(async ({ outfitId }) => ({
      stopReason: "end_turn",
      text: JSON.stringify(contract.modelCalls.find(({ output }) => output.outfitId === outfitId)?.output),
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.resetAllMocks();
    vi.restoreAllMocks();
  });

  it.each([
    ["invalid JSON", "{"],
    ["an unregistered theme", JSON.stringify({ ...request, themeId: "unknown" })],
    ["outfitIds that is not an array", JSON.stringify({ ...request, outfitIds: "outfit-01" })],
    ["the wrong outfit count", JSON.stringify({ ...request, outfitIds: request.outfitIds.slice(1) })],
    ["duplicate outfit IDs", JSON.stringify({ ...request, outfitIds: [...request.outfitIds.slice(1), "outfit-08"] })],
    ["an unregistered outfit", JSON.stringify({ ...request, outfitIds: [...request.outfitIds.slice(1), "unknown"] })],
  ])("rejects %s before creating a provider", async (_label, body) => {
    const response = await post(body);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_request", message: expect.any(String) } });
    expect(createOpenAIProvider).not.toHaveBeenCalled();
    expect(call).not.toHaveBeenCalled();
  });

  it("returns a ranked battle and reuses one provider", async () => {
    const response = await post(JSON.stringify(request));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ theme: contract.uiResponse.theme, rankings: expect.any(Array) });
    expect(body.rankings).toHaveLength(8);
    expect(body.rankings[0]).toMatchObject({ outfitId: "outfit-08", rank: 1 });
    expect(createOpenAIProvider).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledTimes(8);
  });

  it("limits by the first forwarded IP and lets requests through again after an hour", async () => {
    vi.stubEnv("JUDGE_RATE_LIMIT_PER_HOUR", "1");
    const body = JSON.stringify(request);
    const start = new Date("2026-12-04T12:00:00Z").getTime();
    vi.setSystemTime(start);

    expect((await post(body, "192.0.2.1, 198.51.100.1")).status).toBe(200);
    vi.setSystemTime(start + 60 * 60 * 1_000 - 1);
    const limited = await post(body, "192.0.2.1, 198.51.100.2");
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: { code: "rate_limited", message: "잠시 후 다시 시도해 주세요." } });
    expect(createOpenAIProvider).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledTimes(8);

    expect((await post(body, "192.0.2.2")).status).toBe(200);
    vi.setSystemTime(start + 60 * 60 * 1_000);
    expect((await post(body, "192.0.2.1")).status).toBe(200);
  });

  it("does not count bad requests against the shared limit for requests without a forwarded IP", async () => {
    vi.stubEnv("JUDGE_RATE_LIMIT_PER_HOUR", "1");
    const body = JSON.stringify(request);
    expect((await post("{")).status).toBe(400);
    expect((await post(body)).status).toBe(200);
    expect((await post(body, " , 198.51.100.1")).status).toBe(429);
    expect(createOpenAIProvider).toHaveBeenCalledOnce();
    expect(call).toHaveBeenCalledTimes(8);
  });

  it("limits simultaneous battles across IPs and releases the slot after success", async () => {
    vi.stubEnv("JUDGE_MAX_CONCURRENT_BATTLES", "1");
    const body = JSON.stringify(request);
    const firstCallStarted = Promise.withResolvers<void>();
    const releaseFirstCall = Promise.withResolvers<void>();
    call.mockImplementationOnce(async ({ outfitId }) => {
      firstCallStarted.resolve();
      await releaseFirstCall.promise;
      return {
        stopReason: "end_turn",
        text: JSON.stringify(contract.modelCalls.find(({ output }) => output.outfitId === outfitId)?.output),
      };
    });

    const firstResponse = post(body, "192.0.2.1");
    try {
      await firstCallStarted.promise;
      const limited = await post(body, "192.0.2.2");
      expect(limited.status).toBe(429);
      expect(await limited.json()).toMatchObject({ error: { code: "rate_limited" } });
      expect(createOpenAIProvider).toHaveBeenCalledOnce();
    } finally {
      releaseFirstCall.resolve();
    }
    expect((await firstResponse).status).toBe(200);
    expect((await post(body, "192.0.2.2")).status).toBe(200);
    expect(call).toHaveBeenCalledTimes(16);
  });

  it.each(["cancellation", "unexpected error"])("releases the slot after %s", async (failure) => {
    vi.stubEnv("JUDGE_MAX_CONCURRENT_BATTLES", "1");
    call.mockRejectedValueOnce(failure === "cancellation"
      ? new ProviderApiError("OpenAI", false, 401, "Invalid credentials", null)
      : new Error("Unexpected transport error"));

    const body = JSON.stringify(request);
    expect((await post(body)).status).toBe(503);
    expect((await post(body)).status).toBe(200);
    expect(createOpenAIProvider).toHaveBeenCalledTimes(2);
  });

  it("returns only cancellation fields and redacts secrets and images from the log", async () => {
    call.mockImplementation(async ({ outfitId, image }) => {
      if (outfitId === "outfit-01") {
        throw new ProviderApiError(
          "OpenAI",
          false,
          401,
          `Invalid test-secret image ${image.base64.slice(0, 64)}`,
          "test-secret",
          image.base64,
        );
      }
      return {
        stopReason: "end_turn",
        text: JSON.stringify(contract.modelCalls.find(({ output }) => output.outfitId === outfitId)?.output),
      };
    });
    const response = await post(JSON.stringify(request));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "game_cancelled", reason: "unrecoverable", failedOutfitIds: ["outfit-01"] },
    });
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining("Invalid [REDACTED] image [REDACTED IMAGE]"));
  });

  it("logs the missing provider key and cancels all requested outfits", async () => {
    vi.mocked(createOpenAIProvider).mockReset();
    vi.stubEnv("OPENAI_API_KEY", undefined);
    vi.stubEnv("GEMINI_API_KEY", undefined);
    vi.stubEnv("ANTHROPIC_API_KEY", undefined);
    const response = await post(JSON.stringify({ ...request, outfitIds: [...request.outfitIds].reverse() }));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: { code: "game_cancelled", reason: "unrecoverable", failedOutfitIds: request.outfitIds },
    });
    expect(call).not.toHaveBeenCalled();
    expect(console.error).toHaveBeenCalledOnce();
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({
      message: "Unexpected judge battle error",
      themeId: request.themeId,
      failedOutfitIds: request.outfitIds,
      error: { name: "Error", message: "Set OPENAI_API_KEY in .env.local or the environment." },
    }));
  });

  it("redacts configured keys before truncating a thrown string in the log", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test+openai");
    vi.stubEnv("GEMINI_API_KEY", "test-gemini");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-anthropic");
    const prefix = "x".repeat(967);
    vi.mocked(createOpenAIProvider).mockImplementation(() => {
      throw `${prefix}test+openai test-gemini test-anthropic this text is truncated`;
    });

    const response = await post(JSON.stringify(request));

    expect(response.status).toBe(503);
    expect(console.error).toHaveBeenCalledOnce();
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({
      message: "Unexpected judge battle error",
      themeId: request.themeId,
      failedOutfitIds: request.outfitIds,
      error: { name: "Error", message: `${prefix}[REDACTED] [REDACTED] [REDACTED] ` },
    }));
  });
});
