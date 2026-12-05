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

/** 모델 기준 점수와 공통·개별 점수는 0~50 정수다. 음수 점수가 들어오면 카운터가 내려가므로 받지 않는다. */
function isJudgeScore(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 50;
}

function isReview(value: unknown): value is Review {
  return isRecord(value)
    && typeof value.judgeId === "string"
    && Object.hasOwn(REVIEW_JUDGES, value.judgeId)
    && (value.themeAdjustment === -1 || value.themeAdjustment === 0 || value.themeAdjustment === 1)
    && isJudgeScore(value.commonScore)
    && isJudgeScore(value.individualScore)
    && Number.isInteger(value.score)
    // 연출은 심사위원별 score를, 순위는 total을 쓰므로 둘이 어긋난 응답은 받지 않는다.
    && value.score === (value.commonScore as number) + (value.individualScore as number);
}

function isRanking(value: unknown): value is Ranking {
  return isRecord(value)
    && typeof value.outfitId === "string"
    && isJudgeScore(value.themeReference)
    && Number.isInteger(value.total)
    && Number.isInteger(value.rank)
    && (value.fallback === undefined || value.fallback === "average")
    && Array.isArray(value.reviews)
    && value.reviews.length === Object.keys(REVIEW_JUDGES).length
    && value.reviews.every(isReview)
    && new Set(value.reviews.map(({ judgeId }) => judgeId)).size === value.reviews.length
    && value.total === value.reviews.reduce((sum, { score }) => sum + score, 0);
}

export function isResult(value: unknown, outfitIds: Set<unknown>): value is BattleSuccessResponse {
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

/** 사이트 데이터 차단 등으로 sessionStorage 접근 자체가 SecurityError를 던질 수 있다. */
function browserSessionStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.sessionStorage;
  } catch {
    return undefined;
  }
}

/** 저장에 성공하면 true. 저장소를 쓸 수 없거나 용량이 부족하면 false(예외를 던지지 않는다). */
export function saveGame(state: GameState, storage = browserSessionStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(GAME_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearGame(storage = browserSessionStorage()): void {
  try {
    storage?.removeItem(GAME_STORAGE_KEY);
  } catch {
    // 지울 수 없는 저장소는 읽을 수도 없으므로 무시한다.
  }
}

/** 키가 없거나, 형식이 틀리거나, 저장소를 읽을 수 없으면 null. */
export function loadGame(storage = browserSessionStorage()): GameState | null {
  try {
    const stored = storage?.getItem(GAME_STORAGE_KEY);
    if (!stored) return null;
    const value: unknown = JSON.parse(stored);
    return isGameState(value) && isConsistentGameState(value) ? value : null;
  } catch {
    return null;
  }
}
