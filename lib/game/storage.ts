import { findOutfit } from "../../data/outfits";
import { findTheme } from "../../data/themes";
import type { BattleSuccessResponse, Ranking, Review } from "../judge/api-types";
import {
  GAME_PHASES,
  PARTICIPANT_COUNT,
  PARTICIPANT_IDS,
  ROUND_COUNT,
  type GameState,
  type Participant,
  type RoundRecord,
} from "./types";

export const GAME_STORAGE_KEY = "pockettwin-game";

const REVIEW_JUDGES: Record<Review["judgeId"], true> = {
  theme: true,
  artist: true,
  design: true,
  story: true,
  impact: true,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isParticipant(value: unknown, index: number): value is Participant {
  return isRecord(value)
    && value.participantId === PARTICIPANT_IDS[index]
    && value.isPlayer === (index === 0)
    && typeof value.name === "string"
    && isRecord(value.avatar)
    && typeof value.avatar.emoji === "string"
    && typeof value.avatar.color === "string";
}

function isReview(value: unknown): value is Review {
  return isRecord(value)
    && typeof value.judgeId === "string"
    && Object.hasOwn(REVIEW_JUDGES, value.judgeId)
    && Number.isFinite(value.themeAdjustment)
    && Number.isFinite(value.commonScore)
    && Number.isFinite(value.individualScore)
    && Number.isFinite(value.score);
}

function isRanking(value: unknown): value is Ranking {
  return isRecord(value)
    && typeof value.outfitId === "string"
    && Number.isFinite(value.themeReference)
    && Number.isFinite(value.total)
    && Number.isInteger(value.rank)
    && (value.fallback === undefined || value.fallback === "average")
    && Array.isArray(value.reviews)
    && value.reviews.length === Object.keys(REVIEW_JUDGES).length
    && value.reviews.every(isReview)
    && new Set(value.reviews.map(({ judgeId }) => judgeId)).size === value.reviews.length;
}

function isResult(value: unknown, outfitIds: Set<unknown>): value is BattleSuccessResponse {
  return isRecord(value)
    && isRecord(value.theme)
    && typeof value.theme.id === "string"
    && typeof value.theme.title === "string"
    && Array.isArray(value.rankings)
    && value.rankings.length === PARTICIPANT_COUNT
    && value.rankings.every(isRanking)
    && new Set(value.rankings.map(({ outfitId }) => outfitId)).size === PARTICIPANT_COUNT
    && value.rankings.every(({ outfitId }) => outfitIds.has(outfitId));
}

function isRound(value: unknown): value is RoundRecord {
  if (!isRecord(value) || !isRecord(value.picks)) return false;

  const picks = Object.entries(value.picks);
  const outfitIds = new Set(picks.map(([, outfitId]) => outfitId));
  return outfitIds.size === picks.length
    && picks.every(([id, outfitId]) => PARTICIPANT_IDS.some((participantId) => participantId === id)
      && typeof outfitId === "string" && findOutfit(outfitId) !== undefined)
    && (value.result === undefined || isResult(value.result, outfitIds));
}

function isGameState(value: unknown): value is GameState {
  return isRecord(value)
    && value.version === 1
    && Array.isArray(value.participants)
    && value.participants.length === PARTICIPANT_COUNT
    && value.participants.every(isParticipant)
    && Array.isArray(value.themeIds)
    && value.themeIds.length === ROUND_COUNT
    && new Set(value.themeIds).size === ROUND_COUNT
    && value.themeIds.every((id) => typeof id === "string" && findTheme(id) !== undefined)
    && Array.isArray(value.rounds)
    && value.rounds.length <= ROUND_COUNT
    && value.rounds.every(isRound)
    && GAME_PHASES.some((phase) => phase === value.phase);
}

export function isConsistentGameState({ phase, rounds, themeIds }: GameState): boolean {
  const roundCount = rounds.length;
  const lastRoundIndex = roundCount - 1;
  if (roundCount > ROUND_COUNT || !rounds.every(({ result }, index) => (
    result === undefined ? index === lastRoundIndex : result.theme.id === themeIds[index]
  ))) {
    return false;
  }

  const hasResult = rounds[lastRoundIndex]?.result !== undefined;
  switch (phase) {
    case "matching":
      return roundCount === 0;
    case "theme":
      return roundCount < ROUND_COUNT && (roundCount === 0 || hasResult);
    case "pick":
    case "judging":
      return roundCount > 0 && !hasResult;
    case "reveal":
      return hasResult;
    case "standings":
      return roundCount < ROUND_COUNT && hasResult;
    case "podium":
      return roundCount === ROUND_COUNT && hasResult;
  }
}

function browserSessionStorage(): Storage | undefined {
  return typeof window === "undefined" ? undefined : window.sessionStorage;
}

export function saveGame(state: GameState, storage = browserSessionStorage()): void {
  storage?.setItem(GAME_STORAGE_KEY, JSON.stringify(state));
}

export function clearGame(storage = browserSessionStorage()): void {
  storage?.removeItem(GAME_STORAGE_KEY);
}

export function loadGame(storage = browserSessionStorage()): GameState | null {
  const stored = storage?.getItem(GAME_STORAGE_KEY);
  if (!stored) return null;

  try {
    const value: unknown = JSON.parse(stored);
    return isGameState(value) && isConsistentGameState(value) ? value : null;
  } catch {
    return null;
  }
}
