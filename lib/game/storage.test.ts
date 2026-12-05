import { expect, it, vi } from "vitest";
import contract from "../../battle-contract.json";
import { findTheme } from "../../data/themes";
import type { BattleSuccessResponse } from "../judge/api-types";
import { createGame } from "./create";
import { clearGame, GAME_STORAGE_KEY, isConsistentGameState, loadGame, saveGame } from "./storage";
import { PARTICIPANT_IDS, ROUND_COUNT, type GamePhase } from "./types";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => { data.clear(); },
    getItem: (key) => data.get(key) ?? null,
    key: (index) => Array.from(data.keys())[index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(key, value); },
  };
}

function completedGame(roundCount = 1) {
  const state = createGame(() => 0);
  const themeIds = [contract.uiResponse.theme.id, ...state.themeIds.slice(1)];
  const picks = Object.fromEntries(PARTICIPANT_IDS.map((id, index) => [id, contract.uiRequest.outfitIds[index]]));
  return {
    ...state,
    themeIds,
    rounds: themeIds.slice(0, roundCount).map((id) => {
      const theme = findTheme(id);
      if (!theme) throw new Error(`Unknown fixture theme ${id}`);
      return {
        picks: { ...picks },
        result: { ...contract.uiResponse, theme: { id, title: theme.title } } as BattleSuccessResponse,
      };
    }),
    phase: "reveal" as const,
  };
}

it("round-trips a judged round and clears only the game key", () => {
  const storage = memoryStorage();
  const state = completedGame();
  storage.setItem("other-key", "keep");

  expect(loadGame(storage)).toBeNull();
  saveGame(state, storage);
  expect(loadGame(storage)).toEqual(state);
  clearGame(storage);
  expect(loadGame(storage)).toBeNull();
  expect(storage.getItem("other-key")).toBe("keep");
});

it("uses browser session storage by default and restores partial picks across rounds", () => {
  const storage = memoryStorage();
  vi.stubGlobal("window", { sessionStorage: storage });
  try {
    const state = completedGame();
    const picking = {
      ...state,
      rounds: [...state.rounds, { picks: { p1: state.rounds[0].picks.p1 } }],
      phase: "pick" as const,
    };

    saveGame(picking);
    expect(loadGame()).toEqual(picking);
    clearGame();
    expect(storage.length).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("does nothing without browser storage during server rendering", () => {
  expect(() => saveGame(completedGame())).not.toThrow();
  expect(loadGame()).toBeNull();
  expect(() => clearGame()).not.toThrow();
});

it("never throws when the browser blocks session storage", () => {
  vi.stubGlobal("window", {
    get sessionStorage(): Storage {
      throw new DOMException("blocked", "SecurityError");
    },
  });
  try {
    expect(saveGame(completedGame())).toBe(false);
    expect(loadGame()).toBeNull();
    expect(() => clearGame()).not.toThrow();
  } finally {
    vi.unstubAllGlobals();
  }

  const failing = { ...memoryStorage(), setItem: () => { throw new DOMException("full", "QuotaExceededError"); } };
  expect(saveGame(completedGame(), failing)).toBe(false);
  expect(saveGame(completedGame(), memoryStorage())).toBe(true);
});

it("rejects malformed JSON", () => {
  const storage = memoryStorage();
  storage.setItem(GAME_STORAGE_KEY, "{");
  expect(loadGame(storage)).toBeNull();
});

it("restores a newly created game", () => {
  const storage = memoryStorage();
  const state = createGame(() => 0);
  expect(isConsistentGameState(state)).toBe(true);
  saveGame(state, storage);
  expect(loadGame(storage)).toEqual(state);
});

const phaseCases: [phase: GamePhase, completedRounds: number, hasPendingRound: boolean, valid: boolean][] = [
  ["matching", 0, false, true],
  ["matching", 0, true, false],
  ["theme", 0, false, true],
  ["theme", 2, false, true],
  ["theme", 1, true, false],
  ["theme", 3, false, false],
  ["pick", 0, true, true],
  ["pick", 0, false, false],
  ["pick", 1, false, false],
  ["judging", 2, true, true],
  ["judging", 0, false, false],
  ["judging", 1, false, false],
  ["reveal", 3, false, true],
  ["reveal", 0, false, false],
  ["reveal", 1, true, false],
  ["standings", 2, false, true],
  ["standings", 0, false, false],
  ["standings", 1, true, false],
  ["standings", 3, false, false],
  ["podium", 3, false, true],
  ["podium", 2, false, false],
  ["podium", 2, true, false],
];

it.each(phaseCases)(
  "%s with %d completed rounds and pending round %s has validity %s",
  (phase, completedRounds, hasPendingRound, valid) => {
    const storage = memoryStorage();
    const game = completedGame(ROUND_COUNT);
    const rounds = game.rounds.slice(0, completedRounds);
    const state = {
      ...game,
      phase,
      rounds: hasPendingRound ? [...rounds, { picks: game.rounds[0].picks }] : rounds,
    };

    expect(isConsistentGameState(state)).toBe(valid);
    saveGame(state, storage);
    expect(loadGame(storage)).toEqual(valid ? state : null);
  },
);

it("rejects a result for a different round theme", () => {
  const storage = memoryStorage();
  const state = completedGame(ROUND_COUNT);
  state.rounds[0].result.theme = state.rounds[1].result.theme;

  saveGame(state, storage);
  expect(loadGame(storage)).toBeNull();
});

it("rejects a missing result in a middle round", () => {
  const storage = memoryStorage();
  const state = completedGame(ROUND_COUNT);
  const [first, middle, last] = state.rounds;

  saveGame({ ...state, rounds: [first, { picks: middle.picks }, last] }, storage);
  expect(loadGame(storage)).toBeNull();
});

const invalidStates: [string, (state: ReturnType<typeof completedGame>) => unknown][] = [
  ["a null state", () => null],
  ["an unknown version", (state) => ({ ...state, version: 2 })],
  ["too few participants", (state) => ({ ...state, participants: state.participants.slice(1) })],
  ["out-of-order participants", (state) => ({ ...state, participants: [...state.participants].reverse() })],
  ["a missing player flag", (state) => { state.participants[0].isPlayer = false; return state; }],
  ["two players", (state) => { state.participants[1].isPlayer = true; return state; }],
  ["a malformed profile", (state) => ({ ...state, participants: [{ ...state.participants[0], avatar: null }, ...state.participants.slice(1)] })],
  ["too few themes", (state) => ({ ...state, themeIds: state.themeIds.slice(1) })],
  ["an unregistered theme", (state) => ({ ...state, themeIds: ["unknown", ...state.themeIds.slice(1)] })],
  ["a repeated theme", (state) => ({ ...state, themeIds: [state.themeIds[1], ...state.themeIds.slice(1)] })],
  ["too many rounds", (state) => ({ ...state, rounds: Array(4).fill({ picks: {} }) })],
  ["a malformed picks object", (state) => ({ ...state, rounds: [{ picks: [] }] })],
  ["an unknown pick slot", (state) => ({ ...state, rounds: [{ picks: { p9: "outfit-01" } }] })],
  ["an unregistered outfit", (state) => ({ ...state, rounds: [{ picks: { p1: "unknown" } }] })],
  ["a repeated pick", (state) => ({ ...state, rounds: [{ picks: { p1: "outfit-01", p2: "outfit-01" } }] })],
  ["too few rankings", (state) => {
    const [{ picks, result }] = state.rounds;
    return { ...state, rounds: [{ picks, result: { ...result, rankings: result.rankings.slice(1) } }] };
  }],
  ["duplicate ranked outfits", (state) => {
    const [{ picks, result }] = state.rounds;
    return { ...state, rounds: [{ picks, result: { ...result, rankings: Array(8).fill(result.rankings[0]) } }] };
  }],
  ["a ranked outfit outside the picks", (state) => {
    delete state.rounds[0].picks.p1;
    return state;
  }],
  ["a malformed ranking total", (state) => {
    const [{ picks, result }] = state.rounds;
    const [first, ...rest] = result.rankings;
    return { ...state, rounds: [{ picks, result: { ...result, rankings: [{ ...first, total: null }, ...rest] } }] };
  }],
  ["an unknown phase", (state) => ({ ...state, phase: "finished" })],
];

it.each(invalidStates)("rejects saved state with %s", (_label, invalidate) => {
  const storage = memoryStorage();
  storage.setItem(GAME_STORAGE_KEY, JSON.stringify(invalidate(completedGame())));
  expect(loadGame(storage)).toBeNull();
});
