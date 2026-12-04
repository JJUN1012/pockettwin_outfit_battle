import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import contract from "../../../battle-contract.json";
import type { Outfit } from "../../../data/outfits";
import { createMockProvider } from "../../../lib/judge/providers/mock";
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
vi.mock("../../../lib/judge/providers/mock");

const request = contract.uiRequest;
const call = vi.fn<JudgeProvider["call"]>();

function post(body: string) {
  return POST(new Request("http://localhost/api/judge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  }));
}

describe("POST /api/judge", () => {
  beforeEach(() => {
    vi.stubEnv("JUDGE_PROVIDER", "mock");
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(createMockProvider).mockReturnValue({ name: "mock", model: "test", settings: {}, call });
    call.mockImplementation(async ({ outfitId }) => ({
      stopReason: "end_turn",
      text: JSON.stringify(contract.modelCalls.find(({ output }) => output.outfitId === outfitId)?.output),
    }));
  });

  afterEach(() => {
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
    expect(createMockProvider).not.toHaveBeenCalled();
    expect(call).not.toHaveBeenCalled();
  });

  it("returns a ranked battle and reuses one provider", async () => {
    const response = await post(JSON.stringify(request));

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ theme: contract.uiResponse.theme, rankings: expect.any(Array) });
    expect(body.rankings).toHaveLength(8);
    expect(body.rankings[0]).toMatchObject({ outfitId: "outfit-08", rank: 1 });
    expect(createMockProvider).toHaveBeenCalledTimes(1);
    expect(call).toHaveBeenCalledTimes(8);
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
    vi.stubEnv("JUDGE_PROVIDER", "openai");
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
    vi.mocked(createMockProvider).mockImplementation(() => {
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
