import { describe, expect, it, vi } from "vitest";
import contract from "../../battle-contract.json";
import { buildOutfitScore, curveThemeScore, parseJudgeResponse, rankOutfits, type ValidationStage } from "./score";

const sample = {
  outfitId: "outfit-01",
  scores: { theme: 40, artist: 30, design: 35, story: 20, impact: 45 },
};

function validate(output: unknown, outfitId = sample.outfitId, random = () => 0.5) {
  return parseJudgeResponse({ stop_reason: "end_turn", text: JSON.stringify(output) }, outfitId, { random });
}

function expectInvalid(output: unknown, stage: ValidationStage) {
  const random = vi.fn(() => 0.5);
  expect(() => validate(output, sample.outfitId, random)).toThrow(expect.objectContaining({ stage }));
  expect(random).not.toHaveBeenCalled();
}

describe("curveThemeScore", () => {
  it.each([
    [0, 0],
    [1, 1],
    [4, 2],
    [5, 3],
    [8, 5],
    [10, 7],
    [15, 12],
    [17, 15],
    [19, 18],
    [20, 19],
    [21, 21],
    [22, 23],
    [24, 28],
    [25, 30],
    [30, 37],
    [35, 42],
    [40, 45],
    [45, 48],
    [50, 50],
  ])("maps %i to %i", (raw, curved) => {
    expect(curveThemeScore(raw)).toBe(curved);
  });

  it("returns nondecreasing integers from 0 through 50", () => {
    let previous = 0;
    for (let raw = 0; raw <= 50; raw++) {
      const curved = curveThemeScore(raw);
      expect(Number.isInteger(curved)).toBe(true);
      expect(curved).toBeGreaterThanOrEqual(previous);
      expect(curved).toBeLessThanOrEqual(50);
      previous = curved;
    }
  });
});

describe("buildOutfitScore", () => {
  it("uses the supplied theme score directly", () => {
    expect(buildOutfitScore(sample.outfitId, { ...sample.scores, theme: 25 }, 0).themeReference).toBe(25);
  });
});

describe("parseJudgeResponse", () => {
  it("uses the curved theme score as the base for every judge", () => {
    const result = validate({ ...sample, scores: { ...sample.scores, theme: 20 } });
    const [themeReview, ...otherReviews] = result.reviews;
    expect(result.themeReference).toBe(19);
    expect(themeReview.individualScore).toBe(19);
    expect(otherReviews.map(({ commonScore }) => commonScore)).toEqual([19, 19, 19, 19]);
  });

  it("builds reviews in judge order and draws a single adjustment for the theme judge", () => {
    const random = vi.fn(() => 0.999);

    expect(validate(sample, sample.outfitId, random)).toEqual({
      outfitId: sample.outfitId,
      themeReference: 45,
      reviews: [
        { judgeId: "theme", themeAdjustment: 1, commonScore: 46, individualScore: 45, score: 91 },
        { judgeId: "artist", themeAdjustment: 0, commonScore: 45, individualScore: 30, score: 75 },
        { judgeId: "design", themeAdjustment: 0, commonScore: 45, individualScore: 35, score: 80 },
        { judgeId: "story", themeAdjustment: 0, commonScore: 45, individualScore: 20, score: 65 },
        { judgeId: "impact", themeAdjustment: 0, commonScore: 45, individualScore: 45, score: 90 },
      ],
      total: 401,
    });
    expect(random).toHaveBeenCalledTimes(1);
  });

  it.each([
    [0, -1],
    [0.5, 0],
    [0.999, 1],
  ])("maps random %f to a theme adjustment of %i", (draw, themeAdjustment) => {
    const [themeReview, ...otherReviews] = validate(sample, sample.outfitId, () => draw).reviews;
    expect(themeReview).toMatchObject({
      themeAdjustment,
      commonScore: 45 + themeAdjustment,
      score: 90 + themeAdjustment,
    });
    for (const review of otherReviews) {
      expect(review).toMatchObject({ themeAdjustment: 0, commonScore: 45 });
    }
  });

  it.each([
    [50, 0.999, 50, 0, 50, 100],
    [50, 0, 50, 0, 50, 100],
    [0, 0, 0, 0, 0, 0],
    [0, 0.999, 0, 0, 0, 0],
    [48, 0.999, 49, 1, 50, 99],
    [49, 0.999, 50, 0, 50, 100],
    [1, 0, 1, -1, 0, 1],
  ])("applies the boundary rules for a theme score of %i with random %f", (theme, draw, themeReference, themeAdjustment, commonScore, score) => {
    const output = { ...sample, scores: { ...sample.scores, theme } };
    const result = validate(output, sample.outfitId, () => draw);
    const [themeReview, ...otherReviews] = result.reviews;
    expect(result.themeReference).toBe(themeReference);
    expect(themeReview).toMatchObject({ themeAdjustment, commonScore, score });
    for (const review of otherReviews) {
      expect(review).toMatchObject({ themeAdjustment: 0, commonScore: themeReference });
    }
  });

  it.each([
    [0, 0, 0],
    [50, 0.999, 500],
  ])("accepts the full total range when all judges give %i", (points, draw, total) => {
    const output = { ...sample, scores: { theme: points, artist: points, design: points, story: points, impact: points } };
    expect(validate(output, sample.outfitId, () => draw).total).toBe(total);
  });

  it.each(["refusal", "max_tokens", "stop_sequence", null])("rejects stop reason %s before parsing", (stop_reason) => {
    expect(() => parseJudgeResponse({ stop_reason, text: "{" }, sample.outfitId))
      .toThrow(expect.objectContaining({ stage: "stop_reason" }));
  });

  it("rejects malformed JSON", () => {
    expect(() => parseJudgeResponse({ stop_reason: "end_turn", text: "{" }, sample.outfitId))
      .toThrow(expect.objectContaining({ stage: "json" }));
  });

  it.each([
    { ...sample, scores: undefined },
    { ...sample, scores: null },
    { ...sample, scores: { ...sample.scores, theme: undefined } },
    { ...sample, scores: { ...sample.scores, theme: "40" } },
    { ...sample, scores: { ...sample.scores, unknown: 40 } },
    { ...sample, total: 371 },
  ])("rejects invalid response shapes %#", (output) => {
    expectInvalid(output, "schema");
  });

  it("checks shape before outfit ID and outfit ID before range", () => {
    const differentOutfit = { ...sample, outfitId: "outfit-02" };
    expectInvalid({ ...differentOutfit, scores: null }, "schema");
    expectInvalid({ ...differentOutfit, scores: { ...sample.scores, theme: 51 } }, "outfitId");
  });

  it.each([
    { theme: 51 },
    { artist: -1 },
    { design: 40.5 },
    { story: 51 },
    { impact: -1 },
  ])("rejects invalid score %j", (scores) => {
    expectInvalid({ ...sample, scores: { ...sample.scores, ...scores } }, "range");
  });
});

describe("rankOutfits", () => {
  const scores = contract.modelCalls.map(({ input, output }) => {
    const ranking = contract.uiResponse.rankings.find(({ outfitId }) => outfitId === output.outfitId);
    if (!ranking) throw new Error(`Fixture is missing a ranking for ${output.outfitId}.`);
    const draw = (ranking.reviews[0].themeAdjustment + 1.5) / 3;
    return validate(output, input.outfit.outfitId, () => draw);
  });

  it("reproduces the sample UI rankings from validated model scores and sample adjustments", () => {
    expect(rankOutfits(scores)).toEqual(contract.uiResponse.rankings);
  });

  it("recomputes totals and assigns ranks 1, 2, 2, 4 with ascending outfit IDs on a tie", () => {
    const shuffled = [scores[6], scores[1], scores[4], scores[7]].map((outfit) => ({ ...outfit, total: 0 }));
    const before = structuredClone(shuffled);
    expect(rankOutfits(shuffled).map(({ outfitId, total, rank }) => [outfitId, total, rank])).toEqual([
      ["outfit-08", 466, 1],
      ["outfit-05", 416, 2],
      ["outfit-07", 416, 2],
      ["outfit-02", 396, 4],
    ]);
    expect(shuffled).toEqual(before);
  });
});
