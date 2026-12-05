import { expect, it } from "vitest";
import { z } from "zod";
import contract from "../../battle-contract.json";
import type { BattleSuccessResponse, GameCancelledResponse, RateLimitedResponse } from "./api-types";
import { JUDGE_IDS } from "./judges";

const successSchema = z.strictObject({
  theme: z.strictObject({ id: z.string(), title: z.string() }),
  rankings: z.array(z.strictObject({
    outfitId: z.string(),
    themeReference: z.number(),
    reviews: z.array(z.strictObject({
      judgeId: z.enum(JUDGE_IDS),
      themeAdjustment: z.number(),
      commonScore: z.number(),
      individualScore: z.number(),
      score: z.number(),
    })),
    total: z.number(),
    rank: z.number(),
    fallback: z.literal("average").optional(),
  })),
}) satisfies z.ZodType<BattleSuccessResponse>;

const cancelledSchema = z.strictObject({
  error: z.strictObject({
    code: z.literal("game_cancelled"),
    reason: z.enum(["multiple_failures", "unrecoverable"]),
    failedOutfitIds: z.array(z.string()),
  }),
}) satisfies z.ZodType<GameCancelledResponse>;

const rateLimitedSchema = z.strictObject({
  error: z.strictObject({ code: z.literal("rate_limited"), message: z.string() }),
}) satisfies z.ZodType<RateLimitedResponse>;

it.each([
  ["uiResponse", successSchema],
  ["uiResponseWithFallback", successSchema],
  ["uiErrorResponse", cancelledSchema],
  ["uiRateLimitedResponse", rateLimitedSchema],
] as const)("validates the %s contract example", (key, schema) => {
  expect(schema.parse(contract[key])).toEqual(contract[key]);
});
