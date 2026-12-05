import { describe, expect, it } from "vitest";
import contract from "../../battle-contract.json";
import { OUTFITS } from "../../data/outfits";
import { findTheme } from "../../data/themes";
import type { BattleSuccessResponse } from "../judge/api-types";
import { createGame } from "./create";
import {
  applyResult,
  currentRound,
  currentTheme,
  fillEmptyPicks,
  finishMatching,
  finishReveal,
  nextEmptySeat,
  nextRound,
  roundNumber,
  setPick,
  startJudging,
  startPicking,
  usedOutfitIds,
} from "./flow";
import { computeStandings } from "./standings";
import { isConsistentGameState } from "./storage";
import { PARTICIPANT_IDS, type GameState } from "./types";

function resultFor(state: GameState): BattleSuccessResponse {
  const theme = currentTheme(state);
  const picks = currentRound(state)?.picks ?? {};
  // 샘플 응답의 점수를 그대로 두고 outfitId만 이번 라운드 picks로 바꾼다(p 순서 = 샘플 요청 순서).
  const byOutfit = new Map(PARTICIPANT_IDS.map((id, index) => [contract.uiRequest.outfitIds[index], picks[id]]));
  return {
    theme: { id: theme.id, title: theme.title },
    rankings: (contract.uiResponse as BattleSuccessResponse).rankings.map((ranking) => ({
      ...ranking,
      outfitId: byOutfit.get(ranking.outfitId) as string,
    })),
  };
}

function pickAll(state: GameState, offset = 0): GameState {
  return PARTICIPANT_IDS.reduce(
    (next, id, index) => setPick(next, id, OUTFITS[(index + offset) % OUTFITS.length].outfitId),
    state,
  );
}

function playRound(state: GameState, offset = 0): GameState {
  const picking = pickAll(startPicking(state), offset);
  const judging = startJudging(picking);
  return finishReveal(applyResult(judging, resultFor(judging)));
}

describe("game flow", () => {
  it("walks a full three-round game with a consistent state at every step", () => {
    const steps: GameState[] = [];
    let state = createGame(() => 0);
    steps.push(state);
    state = finishMatching(state);
    steps.push(state);

    for (let round = 1; round <= 3; round++) {
      expect(state.phase).toBe("theme");
      expect(roundNumber(state)).toBe(round);
      expect(currentTheme(state).id).toBe(state.themeIds[round - 1]);

      state = startPicking(state);
      steps.push(state);
      expect(roundNumber(state)).toBe(round);
      state = pickAll(state, round);
      steps.push(state);
      state = startJudging(state);
      steps.push(state);
      state = applyResult(state, resultFor(state));
      steps.push(state);
      state = finishReveal(state);
      steps.push(state);
      if (round < 3) {
        expect(state.phase).toBe("standings");
        state = nextRound(state);
        steps.push(state);
      }
    }

    expect(state.phase).toBe("podium");
    expect(state.rounds).toHaveLength(3);
    for (const step of steps) expect(isConsistentGameState(step)).toBe(true);
    expect(computeStandings(state).every(({ roundTotals }) => roundTotals.length === 3)).toBe(true);
  });

  it("rejects transitions from the wrong phase", () => {
    const game = createGame(() => 0);
    expect(() => startPicking(game)).toThrow();
    expect(() => finishReveal(game)).toThrow();
    expect(() => nextRound(game)).toThrow();
    expect(() => setPick(game, "p1", "outfit-01")).toThrow();
    expect(() => finishMatching(finishMatching(game))).toThrow();
  });

  it("does not mutate the input state", () => {
    const game = finishMatching(createGame(() => 0));
    const snapshot = structuredClone(game);
    const picking = startPicking(game);
    const picked = setPick(picking, "p1", "outfit-01");
    expect(game).toEqual(snapshot);
    expect(currentRound(picking)?.picks).toEqual({});
    expect(currentRound(picked)?.picks).toEqual({ p1: "outfit-01" });
  });

  it("keeps outfits unique within a round but allows re-picking and swapping a seat", () => {
    let state = startPicking(finishMatching(createGame(() => 0)));
    state = setPick(state, "p1", "outfit-01");
    expect(() => setPick(state, "p2", "outfit-01")).toThrow();
    expect(() => setPick(state, "p2", "missing-outfit")).toThrow();
    state = setPick(state, "p1", "outfit-01");
    state = setPick(state, "p1", "outfit-02");
    state = setPick(state, "p2", "outfit-01");
    expect(currentRound(state)?.picks).toEqual({ p1: "outfit-02", p2: "outfit-01" });
  });

  it("allows the same outfit again in a later round", () => {
    const afterRound1 = nextRound(playRound(finishMatching(createGame(() => 0))));
    const round2 = setPick(startPicking(afterRound1), "p1", currentRound(afterRound1)?.picks.p1 as string);
    expect(currentRound(round2)?.picks.p1).toBe(currentRound(afterRound1)?.picks.p1);
  });

  it("fills only empty seats with unused outfits", () => {
    let state = startPicking(finishMatching(createGame(() => 0)));
    state = setPick(state, "p3", "outfit-05");
    for (const random of [() => 0, () => 0.999999, () => 0.5]) {
      const filled = fillEmptyPicks(state, random);
      const picks = currentRound(filled)?.picks ?? {};
      expect(picks.p3).toBe("outfit-05");
      expect(usedOutfitIds(picks).size).toBe(8);
      expect(isConsistentGameState(filled)).toBe(true);
    }
  });

  it("requires all eight seats before judging", () => {
    const state = setPick(startPicking(finishMatching(createGame(() => 0))), "p1", "outfit-01");
    expect(() => startJudging(state)).toThrow();
  });

  it("finds the next empty seat cyclically", () => {
    expect(nextEmptySeat({})).toBe("p1");
    expect(nextEmptySeat({ p1: "a" }, "p1")).toBe("p2");
    expect(nextEmptySeat({ p1: "a", p8: "b" }, "p8")).toBe("p2");
    expect(nextEmptySeat({ p2: "a", p3: "b" }, "p2")).toBe("p4");
    const full = Object.fromEntries(PARTICIPANT_IDS.map((id) => [id, id]));
    expect(nextEmptySeat(full)).toBeUndefined();
    expect(nextEmptySeat(full, "p4")).toBeUndefined();
  });

  it("names the upcoming round on the theme screen and the current round elsewhere", () => {
    const theme = finishMatching(createGame(() => 0));
    expect(roundNumber(theme)).toBe(1);
    const standings = playRound(theme);
    expect(roundNumber(standings)).toBe(1);
    expect(currentTheme(standings).id).toBe(theme.themeIds[0]);
    const nextTheme = nextRound(standings);
    expect(roundNumber(nextTheme)).toBe(2);
    expect(findTheme(currentTheme(nextTheme).id)).toBeDefined();
    expect(currentTheme(nextTheme).id).toBe(theme.themeIds[1]);
  });
});
