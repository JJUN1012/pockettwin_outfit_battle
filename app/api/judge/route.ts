import { findOutfit, type Outfit } from "../../../data/outfits";
import { findTheme } from "../../../data/themes";
import type {
  BattleSuccessResponse,
  CancellationReason,
  GameCancelledResponse,
  InvalidRequestResponse,
  RateLimitedResponse,
} from "../../../lib/judge/api-types";
import { runBattle } from "../../../lib/judge/battle";
import { acquireBattleSlot } from "../../../lib/judge/battle-limit";

// The default battle deadline is 240 s, leaving time to respond before the platform limit.
export const maxDuration = 300;

// Cache Components uses the Node.js runtime for route handlers.
const BATTLE_SIZE = 8;

function invalidRequest(message: string): Response {
  return Response.json({ error: { code: "invalid_request", message } } satisfies InvalidRequestResponse, { status: 400 });
}

function cancelGame(reason: CancellationReason, failedOutfitIds: string[]): Response {
  return Response.json({
    error: { code: "game_cancelled", reason, failedOutfitIds },
  } satisfies GameCancelledResponse, { status: 503 });
}

function redactApiKeys(value: string): string {
  const apiKeys = [
    process.env.OPENAI_API_KEY?.trim(),
    process.env.GEMINI_API_KEY?.trim(),
    process.env.ANTHROPIC_API_KEY?.trim(),
  ].filter((key): key is string => Boolean(key));
  if (apiKeys.length === 0) return value;

  const pattern = apiKeys
    .sort((a, b) => b.length - a.length)
    .map((key) => key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|");
  return value.replace(new RegExp(pattern, "g"), "[REDACTED]");
}

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidRequest("요청 본문은 JSON이어야 합니다.");
  }
  if (typeof body !== "object" || body === null) {
    return invalidRequest("요청 본문에 themeId와 outfitIds가 필요합니다.");
  }

  const theme = "themeId" in body && typeof body.themeId === "string" ? findTheme(body.themeId) : undefined;
  if (!theme) return invalidRequest("등록된 주제 ID를 입력해 주세요.");

  if (!("outfitIds" in body) || !Array.isArray(body.outfitIds) || body.outfitIds.length !== BATTLE_SIZE) {
    return invalidRequest("코디 ID를 정확히 8개 입력해 주세요.");
  }
  const outfitIds: unknown[] = body.outfitIds;
  if (new Set(outfitIds).size !== BATTLE_SIZE) {
    return invalidRequest("코디 ID는 중복될 수 없습니다.");
  }

  const outfits: Outfit[] = [];
  for (const outfitId of outfitIds) {
    const outfit = typeof outfitId === "string" ? findOutfit(outfitId) : undefined;
    if (!outfit) return invalidRequest("등록된 코디 ID만 입력해 주세요.");
    outfits.push(outfit);
  }

  let releaseSlot: (() => void) | undefined;
  try {
    if (process.env.JUDGE_PROVIDER?.trim() !== "mock") {
      const ip = request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim() || "unknown";
      releaseSlot = acquireBattleSlot(ip);
      if (!releaseSlot) {
        return Response.json({
          error: { code: "rate_limited", message: "잠시 후 다시 시도해 주세요." },
        } satisfies RateLimitedResponse, { status: 429 });
      }
    }
    const result = await runBattle(theme, outfits);
    if (!result.ok) return cancelGame(result.reason, result.failedOutfitIds);
    return Response.json({ theme: result.theme, rankings: result.rankings } satisfies BattleSuccessResponse);
  } catch (error) {
    const failedOutfitIds = outfits.map(({ outfitId }) => outfitId).sort();
    console.error(JSON.stringify({
      message: "Unexpected judge battle error",
      themeId: theme.id,
      failedOutfitIds,
      error: {
        name: redactApiKeys(error instanceof Error ? error.name : "Error"),
        message: redactApiKeys(error instanceof Error ? error.message : String(error)).slice(0, 1000),
      },
    }));
    return cancelGame("unrecoverable", failedOutfitIds);
  } finally {
    releaseSlot?.();
  }
}
