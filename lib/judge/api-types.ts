import type { JudgeId } from "./judges";

export type JudgeRequest = { themeId: string; outfitIds: string[] };

export type Review = {
  judgeId: JudgeId;
  themeAdjustment: number;
  commonScore: number;
  individualScore: number;
  score: number;
};

export type OutfitScore = {
  outfitId: string;
  themeReference: number;
  reviews: Review[];
  total: number;
  fallback?: "average";
};

export type Ranking = OutfitScore & { rank: number };

export type BattleSuccessResponse = { theme: { id: string; title: string }; rankings: Ranking[] };

export type CancellationReason = "multiple_failures" | "unrecoverable";

export type GameCancelledResponse = {
  error: { code: "game_cancelled"; reason: CancellationReason; failedOutfitIds: string[] };
};

export type RateLimitedResponse = { error: { code: "rate_limited"; message: string } };

export type InvalidRequestResponse = { error: { code: "invalid_request"; message: string } };

export type JudgeApiResponse = BattleSuccessResponse | GameCancelledResponse | RateLimitedResponse | InvalidRequestResponse;
