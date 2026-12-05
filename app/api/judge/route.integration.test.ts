import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { OUTFITS } from "../../../data/outfits";
import { drawThemes } from "../../../data/themes";
import type { BattleSuccessResponse, JudgeRequest } from "../../../lib/judge/api-types";
import { resetBattleLimitsForTests } from "../../../lib/judge/battle-limit";
import { JUDGE_IDS } from "../../../lib/judge/judges";
import { POST } from "./route";

const [{ id, title }] = drawThemes(1, () => 0.5);
const outfitIds = OUTFITS.map(({ outfitId }) => outfitId);

function postBattle() {
  return POST(new Request("http://localhost/api/judge", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": "192.0.2.1" },
    body: JSON.stringify({ themeId: id, outfitIds } satisfies JudgeRequest),
  }));
}

beforeEach(() => {
  resetBattleLimitsForTests();
  vi.stubEnv("JUDGE_PROVIDER", "mock");
  vi.stubEnv("JUDGE_BATTLE_TIMEOUT_MS", undefined);
  vi.stubEnv("MOCK_JUDGE_DELAY_MS", undefined);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("judges all eight registered outfits with the drawn theme and real image files", async () => {
  const response = await postBattle();

  expect(response.status).toBe(200);
  const body: BattleSuccessResponse = await response.json();
  expect(body.theme).toEqual({ id, title });
  expect(body.rankings).toHaveLength(8);
  expect(body.rankings.map(({ outfitId }) => outfitId).sort()).toEqual(outfitIds.toSorted());
  for (const ranking of body.rankings) {
    expect(ranking.reviews.map(({ judgeId }) => judgeId)).toEqual(JUDGE_IDS);
    expect(ranking).not.toHaveProperty("fallback");
  }
  expect(console.warn).not.toHaveBeenCalled();
});

it("allows repeated and concurrent mock battles from the same IP above both limits", async () => {
  vi.stubEnv("JUDGE_RATE_LIMIT_PER_HOUR", "1");
  vi.stubEnv("JUDGE_MAX_CONCURRENT_BATTLES", "1");
  vi.stubEnv("MOCK_JUDGE_DELAY_MS", "20");

  const responses = await Promise.all([postBattle(), postBattle()]);

  expect(responses.map(({ status }) => status)).toEqual([200, 200]);
  expect((await postBattle()).status).toBe(200);
});
