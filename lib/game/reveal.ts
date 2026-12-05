import type { Ranking } from "../judge/api-types";
import { JUDGE_IDS, type JudgeId } from "../judge/judges";
import { computeStandings } from "./standings";
import type { GameState, ParticipantId, RoundRecord } from "./types";

export const REVEAL_MIN_DELAY_MS = 500;
export const REVEAL_MAX_DELAY_MS = 3000;
export const COUNT_UP_DURATION_MS = 600;
export const AUTO_ADVANCE_MS = 1500;

/** 심사위원마다 독립된 공개 지연(ms, 정수 균등 분포). 연출용이라 저장하지 않는다. */
export function drawRevealDelays(random = Math.random): Record<JudgeId, number> {
  const span = REVEAL_MAX_DELAY_MS - REVEAL_MIN_DELAY_MS + 1;
  return Object.fromEntries(
    JUDGE_IDS.map((judgeId) => [judgeId, REVEAL_MIN_DELAY_MS + Math.floor(random() * span)]),
  ) as Record<JudgeId, number>;
}

export function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - (1 - clamped) ** 3;
}

export function countUpValue(from: number, to: number, elapsedMs: number, durationMs = COUNT_UP_DURATION_MS): number {
  if (elapsedMs >= durationMs) return to;
  return from + Math.round((to - from) * easeOutCubic(elapsedMs / durationMs));
}

export function participantRoundScore(round: RoundRecord, participantId: ParticipantId): Ranking {
  const outfitId = round.picks[participantId];
  const ranking = round.result?.rankings.find((item) => item.outfitId === outfitId);
  if (!ranking) throw new Error(`Missing round score for ${participantId} (${outfitId}).`);
  return ranking;
}

/** 현재(마지막) 라운드 직전까지의 누적 총점. 라운드 1은 0점이다. */
export function startTotal(state: Pick<GameState, "participants" | "rounds">, participantId: ParticipantId): number {
  const standing = computeStandings(state, Math.max(0, state.rounds.length - 1))
    .find(({ participant }) => participant.participantId === participantId);
  if (!standing) throw new Error(`Unknown participant ${participantId}.`);
  return standing.total;
}
