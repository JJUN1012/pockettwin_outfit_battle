import { findOutfit, OUTFITS } from "../../data/outfits";
import { findTheme, type Theme } from "../../data/themes";
import type { BattleSuccessResponse } from "../judge/api-types";
import { roundOutfitIds } from "./create";
import {
  PARTICIPANT_IDS,
  ROUND_COUNT,
  type GamePhase,
  type GameState,
  type ParticipantId,
  type RoundRecord,
} from "./types";

type Picks = RoundRecord["picks"];

function assertPhase(state: GameState, phase: GamePhase): void {
  if (state.phase !== phase) {
    throw new Error(`Expected phase ${phase}, got ${state.phase}.`);
  }
}

function lastRound(state: GameState): RoundRecord {
  const round = currentRound(state);
  if (!round) throw new Error("No round has started.");
  return round;
}

function withLastRound(state: GameState, round: RoundRecord, phase: GamePhase = state.phase): GameState {
  return { ...state, rounds: [...state.rounds.slice(0, -1), round], phase };
}

export function currentRound(state: GameState): RoundRecord | undefined {
  return state.rounds[state.rounds.length - 1];
}

/** 1부터 센 화면 표시용 라운드 번호. theme 단계에서는 곧 시작할 라운드다. */
export function roundNumber(state: GameState): number {
  return state.phase === "theme" ? state.rounds.length + 1 : Math.max(1, state.rounds.length);
}

export function currentTheme(state: GameState): Theme {
  const themeId = state.themeIds[roundNumber(state) - 1];
  const theme = themeId === undefined ? undefined : findTheme(themeId);
  if (!theme) throw new Error(`Unknown theme for round ${roundNumber(state)}.`);
  return theme;
}

export function usedOutfitIds(picks: Picks): Set<string> {
  return new Set(Object.values(picks).filter((outfitId): outfitId is string => outfitId !== undefined));
}

/** `after` 다음 자리부터 순환하며 첫 빈자리를 찾는다. `after`가 없으면 p1부터. */
export function nextEmptySeat(picks: Picks, after?: ParticipantId): ParticipantId | undefined {
  const start = after === undefined ? 0 : PARTICIPANT_IDS.indexOf(after) + 1;
  for (let offset = 0; offset < PARTICIPANT_IDS.length; offset++) {
    const id = PARTICIPANT_IDS[(start + offset) % PARTICIPANT_IDS.length];
    if (picks[id] === undefined) return id;
  }
  return undefined;
}

export function finishMatching(state: GameState): GameState {
  assertPhase(state, "matching");
  return { ...state, phase: "theme" };
}

export function startPicking(state: GameState): GameState {
  assertPhase(state, "theme");
  if (state.rounds.length >= ROUND_COUNT) throw new Error("All rounds have been played.");
  return { ...state, rounds: [...state.rounds, { picks: {} }], phase: "pick" };
}

export function setPick(state: GameState, participantId: ParticipantId, outfitId: string): GameState {
  assertPhase(state, "pick");
  if (!findOutfit(outfitId)) throw new Error(`Unknown outfit ${outfitId}.`);
  const round = lastRound(state);
  const takenBy = PARTICIPANT_IDS.find((id) => id !== participantId && round.picks[id] === outfitId);
  if (takenBy) throw new Error(`${outfitId} is already picked by ${takenBy}.`);
  return withLastRound(state, { ...round, picks: { ...round.picks, [participantId]: outfitId } });
}

export function fillEmptyPicks(state: GameState, random = Math.random): GameState {
  assertPhase(state, "pick");
  const round = lastRound(state);
  const used = usedOutfitIds(round.picks);
  const remaining = OUTFITS.map(({ outfitId }) => outfitId).filter((outfitId) => !used.has(outfitId));
  const picks: Picks = { ...round.picks };
  for (const id of PARTICIPANT_IDS) {
    if (picks[id] !== undefined) continue;
    if (remaining.length === 0) throw new Error("Not enough outfits to fill every seat.");
    const [outfitId] = remaining.splice(Math.floor(random() * remaining.length), 1);
    picks[id] = outfitId;
  }
  return withLastRound(state, { ...round, picks });
}

export function startJudging(state: GameState): GameState {
  assertPhase(state, "pick");
  roundOutfitIds(lastRound(state).picks);
  return { ...state, phase: "judging" };
}

export function applyResult(state: GameState, result: BattleSuccessResponse): GameState {
  assertPhase(state, "judging");
  return withLastRound(state, { ...lastRound(state), result }, "reveal");
}

export function finishReveal(state: GameState): GameState {
  assertPhase(state, "reveal");
  return { ...state, phase: state.rounds.length < ROUND_COUNT ? "standings" : "podium" };
}

export function nextRound(state: GameState): GameState {
  assertPhase(state, "standings");
  return { ...state, phase: "theme" };
}
