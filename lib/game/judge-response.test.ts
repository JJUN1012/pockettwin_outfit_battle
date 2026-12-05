import { expect, it } from "vitest";
import contract from "../../battle-contract.json";
import { classifyJudgeResponse } from "./judge-response";

const expected = { themeId: contract.uiRequest.themeId, outfitIds: contract.uiRequest.outfitIds };

it("accepts a 200 response that matches the requested theme and outfits", () => {
  expect(classifyJudgeResponse(200, contract.uiResponse, expected)).toEqual({ kind: "success", result: contract.uiResponse });
  expect(classifyJudgeResponse(200, contract.uiResponseWithFallback, expected).kind).toBe("success");
});

it("cancels a 200 response with the wrong shape, theme, or outfits", () => {
  expect(classifyJudgeResponse(200, { ok: true }, expected).kind).toBe("cancelled");
  expect(classifyJudgeResponse(200, null, expected).kind).toBe("cancelled");
  expect(classifyJudgeResponse(200, contract.uiResponse, { ...expected, themeId: "dino-last-supper" }).kind)
    .toBe("cancelled");
  expect(classifyJudgeResponse(200, contract.uiResponse, {
    ...expected,
    outfitIds: [...expected.outfitIds.slice(0, 7), "outfit-99"],
  }).kind).toBe("cancelled");
  const short = { ...contract.uiResponse, rankings: contract.uiResponse.rankings.slice(0, 7) };
  expect(classifyJudgeResponse(200, short, expected).kind).toBe("cancelled");
});

it("cancels a 200 response whose totals disagree with the judge scores", () => {
  const [first, ...rest] = contract.uiResponse.rankings;
  const wrongTotal = { ...contract.uiResponse, rankings: [{ ...first, total: first.total + 1 }, ...rest] };
  expect(classifyJudgeResponse(200, wrongTotal, expected).kind).toBe("cancelled");

  const [review, ...otherReviews] = first.reviews;
  const wrongScore = {
    ...contract.uiResponse,
    rankings: [{ ...first, reviews: [{ ...review, score: review.score + 1 }, ...otherReviews], total: first.total + 1 }, ...rest],
  };
  expect(classifyJudgeResponse(200, wrongScore, expected).kind).toBe("cancelled");
});

it("cancels a 200 response with judge scores outside the 0-50 integer range", () => {
  const [first, ...rest] = contract.uiResponse.rankings;
  const [review, ...otherReviews] = first.reviews;
  // 합계는 맞지만 개별 점수가 음수라 팻말이 공개되면 카운터가 내려가는 응답
  const withReview = (changed: typeof review) => {
    const reviews = [changed, ...otherReviews];
    const total = reviews.reduce((sum, { score }) => sum + score, 0);
    return { ...contract.uiResponse, rankings: [{ ...first, reviews, total }, ...rest] };
  };
  const negative = withReview({ ...review, commonScore: 0, individualScore: -1, score: -1 });
  const tooHigh = withReview({ ...review, individualScore: 51, score: review.commonScore + 51 });
  const fractional = withReview({ ...review, individualScore: 10.5, score: review.commonScore + 10.5 });
  const badAdjustment = withReview({ ...review, themeAdjustment: 2 });
  for (const body of [negative, tooHigh, fractional, badAdjustment]) {
    expect(classifyJudgeResponse(200, body, expected).kind).toBe("cancelled");
  }
});

it("reports rate limiting only for a 429 rate_limited body", () => {
  expect(classifyJudgeResponse(429, contract.uiRateLimitedResponse, expected)).toEqual({ kind: "rate_limited" });
  expect(classifyJudgeResponse(429, { error: { code: "other" } }, expected).kind).toBe("cancelled");
  expect(classifyJudgeResponse(429, "Too Many Requests", expected).kind).toBe("cancelled");
});

it("cancels every other status", () => {
  expect(classifyJudgeResponse(503, contract.uiErrorResponse, expected).kind).toBe("cancelled");
  expect(classifyJudgeResponse(400, { error: { code: "invalid_request", message: "x" } }, expected).kind)
    .toBe("cancelled");
  expect(classifyJudgeResponse(500, {}, expected).kind).toBe("cancelled");
  expect(classifyJudgeResponse(201, contract.uiResponse, expected).kind).toBe("cancelled");
});
