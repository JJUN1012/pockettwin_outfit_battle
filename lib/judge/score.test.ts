import { describe, expect, it } from "vitest";
import contract from "../../battle-contract.json";
import { parseJudgeResponse, rankOutfits, type ValidationStage } from "./score";

const sample = contract.modelCalls[0].output;

function validate(output: unknown, outfitId = sample.outfitId) {
  return parseJudgeResponse({ stop_reason: "end_turn", text: JSON.stringify(output) }, outfitId);
}

function expectInvalid(output: unknown, stage: ValidationStage) {
  expect(() => validate(output)).toThrow(expect.objectContaining({ stage }));
}

function withReference(themeReference: number, artistAdjustment: number) {
  const reviews = sample.reviews.map(({ judgeId }) => {
    const themeAdjustment = judgeId === "artist" ? artistAdjustment : 0;
    const commonScore = judgeId === "artist"
      ? (artistAdjustment > 0 ? 50 : 0)
      : themeReference;
    const individualScore = artistAdjustment > 0 ? 50 : 0;
    return { judgeId, themeAdjustment, commonScore, individualScore, score: commonScore + individualScore };
  });
  return { ...sample, themeReference, reviews, total: reviews.reduce((sum, review) => sum + review.score, 0) };
}

describe("parseJudgeResponse", () => {
  it("accepts every sample model response with its requested outfit ID", () => {
    for (const { input, output } of contract.modelCalls) {
      expect(validate(output, input.outfit.outfitId)).toEqual(output);
    }
  });

  it("accepts the five judges in any order", () => {
    const output = { ...sample, reviews: [...sample.reviews].reverse() };
    expect(validate(output)).toEqual(output);
  });

  it.each([
    [48, 5, 50, 100],
    [2, -5, 0, 0],
  ])("clamps reference %i with adjustment %i to a commonScore of %i", (reference, adjustment, commonScore, score) => {
    expect(validate(withReference(reference, adjustment)).reviews[1]).toMatchObject({ commonScore, score });
  });

  it.each([
    [0, -5, 0],
    [50, 5, 500],
  ])("accepts the full total range at themeReference %i", (reference, adjustment, total) => {
    expect(validate(withReference(reference, adjustment)).total).toBe(total);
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
    { ...sample, total: undefined },
    { ...sample, reviews: null },
    { ...sample, themeReference: "44" },
    { ...sample, themeReference: 40.5 },
    { ...sample, rationale: "extra output" },
    { ...sample, reviews: [{ ...sample.reviews[0], comment: "extra output" }, ...sample.reviews.slice(1)] },
  ])("rejects invalid response shapes %#", (output) => {
    expectInvalid(output, "schema");
  });

  it("rejects a different outfit ID", () => {
    expectInvalid({ ...sample, outfitId: "outfit-02" }, "outfitId");
  });

  it.each([
    ["missing", sample.reviews.slice(1)],
    ["duplicate in a five-review response", [sample.reviews[1], ...sample.reviews.slice(1)]],
    ["extra duplicate", [...sample.reviews, sample.reviews[0]]],
    ["unknown", [{ ...sample.reviews[0], judgeId: "unknown" }, ...sample.reviews.slice(1)]],
  ])("rejects %s judges", (_case, reviews) => {
    expectInvalid({ ...sample, reviews }, "judges");
  });

  it.each([-1, 51])("rejects themeReference %i", (themeReference) => {
    expectInvalid({ ...sample, themeReference }, "range");
  });

  it.each([
    [0, { themeAdjustment: -1 }],
    [0, { themeAdjustment: 1 }],
    [1, { themeAdjustment: -6 }],
    [1, { themeAdjustment: 6 }],
    [1, { individualScore: -1 }],
    [1, { individualScore: 51 }],
  ])("rejects review %i with out-of-range fields %j", (index, fields) => {
    const output = structuredClone(sample);
    Object.assign(output.reviews[index], fields);
    expectInvalid(output, "range");
  });

  it.each([
    { commonScore: 43 },
    { commonScore: 51 },
    { score: 87 },
    { score: 101 },
  ])("rejects inconsistent review fields %j even if the total matches the submitted scores", (fields) => {
    const output = structuredClone(sample);
    Object.assign(output.reviews[0], fields);
    output.total = output.reviews.reduce((sum, review) => sum + review.score, 0);
    expectInvalid(output, "derived_scores");
  });

  it.each([-1, 414, 501])("rejects an inconsistent total of %i", (total) => {
    expectInvalid({ ...sample, total }, "derived_scores");
  });
});

describe("rankOutfits", () => {
  const scores = contract.modelCalls.map(({ input, output }) => validate(output, input.outfit.outfitId));

  it("reproduces the sample UI rankings from validated model scores", () => {
    expect(rankOutfits(scores)).toEqual(contract.uiResponse.rankings);
  });

  it("recomputes totals and assigns ranks 1, 2, 2, 4 with ascending outfit IDs on a tie", () => {
    const shuffled = [scores[6], scores[1], scores[4], scores[7]].map((outfit) => ({ ...outfit, total: 0 }));
    const before = structuredClone(shuffled);
    expect(rankOutfits(shuffled).map(({ outfitId, total, rank }) => [outfitId, total, rank])).toEqual([
      ["outfit-08", 462, 1],
      ["outfit-05", 387, 2],
      ["outfit-07", 387, 2],
      ["outfit-02", 363, 4],
    ]);
    expect(shuffled).toEqual(before);
  });
});
