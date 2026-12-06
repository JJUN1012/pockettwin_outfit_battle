import { expect, it } from "vitest";
import contract from "../../battle-contract.json";
import type { BattleSuccessResponse } from "../judge/api-types";
import { JUDGE_IDS } from "../judge/judges";
import { createGame } from "./create";
import {
  CAMERA_PAN_MS,
  RUNWAY_ARRIVE_MS,
  RUNWAY_SCENE_MS,
  RUNWAY_STEP_WINDOWS,
  RUNWAY_WALK_MS,
  COUNT_UP_DURATION_MS,
  countUpValue,
  drawRevealDelays,
  easeOutCubic,
  participantRoundScore,
  returnsToRunway,
  REVEAL_MAX_DELAY_MS,
  REVEAL_MIN_DELAY_MS,
  startTotal,
} from "./reveal";
import { PARTICIPANT_IDS, type RoundRecord } from "./types";

const { participants } = createGame(() => 0);
const judged: RoundRecord = {
  picks: Object.fromEntries(PARTICIPANT_IDS.map((id, index) => [id, contract.uiRequest.outfitIds[index]])),
  result: contract.uiResponse as BattleSuccessResponse,
};

it("draws an integer delay between 0.5 and 3 seconds for every judge", () => {
  expect(drawRevealDelays(() => 0)).toEqual(Object.fromEntries(JUDGE_IDS.map((id) => [id, REVEAL_MIN_DELAY_MS])));
  expect(drawRevealDelays(() => 0.999999)).toEqual(Object.fromEntries(JUDGE_IDS.map((id) => [id, REVEAL_MAX_DELAY_MS])));
  const values = [0.1, 0.9, 0.3, 0.7, 0.5];
  let call = 0;
  const delays = drawRevealDelays(() => values[call++]);
  expect(Object.keys(delays)).toEqual([...JUDGE_IDS]);
  for (const delay of Object.values(delays)) {
    expect(Number.isInteger(delay)).toBe(true);
    expect(delay).toBeGreaterThanOrEqual(REVEAL_MIN_DELAY_MS);
    expect(delay).toBeLessThanOrEqual(REVEAL_MAX_DELAY_MS);
  }
  expect(new Set(Object.values(delays)).size).toBe(5);
});

it("keeps the walking windows inside the runway scene and in order", () => {
  let previousEnd = 0;
  for (const [start, end] of RUNWAY_STEP_WINDOWS) {
    expect(start).toBeGreaterThanOrEqual(previousEnd);
    expect(end).toBeGreaterThan(start);
    expect(end).toBeLessThanOrEqual(RUNWAY_SCENE_MS);
    previousEnd = end;
  }
  expect(CAMERA_PAN_MS).toBeGreaterThan(0);
});

it("starts walking as soon as the runway scene starts (no runway curtain)", () => {
  expect(RUNWAY_STEP_WINDOWS[0][0]).toBe(0);
  expect(RUNWAY_STEP_WINDOWS[0][1]).toBe(RUNWAY_ARRIVE_MS);
  expect(RUNWAY_ARRIVE_MS).toBe(RUNWAY_WALK_MS);
});

it("ends the runway with the model standing on the stage for about two seconds (no walk back)", () => {
  expect(RUNWAY_STEP_WINDOWS).toHaveLength(1);
  const [[, walkEnd]] = RUNWAY_STEP_WINDOWS;
  const standMs = RUNWAY_SCENE_MS - walkEnd;
  expect(standMs).toBeGreaterThanOrEqual(1800);
  expect(standMs).toBeLessThanOrEqual(2200);
});

it("returns to the runway between participants and skips the return after p8", () => {
  expect(PARTICIPANT_IDS.map((_, index) => returnsToRunway(index, PARTICIPANT_IDS.length, false)))
    .toEqual([true, true, true, true, true, true, true, false]);
});

it("skips every return with reduced motion", () => {
  for (const index of PARTICIPANT_IDS.keys()) {
    expect(returnsToRunway(index, PARTICIPANT_IDS.length, true)).toBe(false);
  }
});

it.each([
  [-1, 8], [0.5, 8], [8, 8], [NaN, 8], [Infinity, 8],
  [0, 0], [0, -1], [0, 8.5], [0, NaN], [0, Infinity],
])("rejects look index %s with participant count %s", (lookIndex, participantCount) => {
  expect(() => returnsToRunway(lookIndex, participantCount, false)).toThrow(RangeError);
});

it("eases out and clamps progress", () => {
  expect(easeOutCubic(-1)).toBe(0);
  expect(easeOutCubic(0)).toBe(0);
  expect(easeOutCubic(1)).toBe(1);
  expect(easeOutCubic(2)).toBe(1);
  expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
});

it("counts up monotonically from the start value to exactly the target", () => {
  expect(countUpValue(100, 197, 0)).toBe(100);
  expect(countUpValue(100, 197, COUNT_UP_DURATION_MS)).toBe(197);
  expect(countUpValue(100, 197, COUNT_UP_DURATION_MS * 3)).toBe(197);
  let previous = 100;
  for (let elapsed = 0; elapsed <= COUNT_UP_DURATION_MS; elapsed += 7) {
    const value = countUpValue(100, 197, elapsed);
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(previous);
    expect(value).toBeLessThanOrEqual(197);
    previous = value;
  }
});

it("finds a participant's ranking by the outfit they picked", () => {
  expect(participantRoundScore(judged, "p8").outfitId).toBe("outfit-08");
  expect(participantRoundScore(judged, "p8").total).toBe(460);
  expect(() => participantRoundScore({ picks: judged.picks }, "p1")).toThrow();
});

it("starts the counter at the total before the current round", () => {
  expect(startTotal({ participants, rounds: [judged] }, "p8")).toBe(0);
  expect(startTotal({ participants, rounds: [judged, judged] }, "p8")).toBe(460);
  expect(startTotal({ participants, rounds: [judged, judged, { picks: judged.picks }] }, "p3")).toBe(896);
});
