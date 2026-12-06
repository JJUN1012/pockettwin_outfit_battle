import type { Ranking } from "../judge/api-types";
import { JUDGE_IDS, type JudgeId } from "../judge/judges";
import { computeStandings } from "./standings";
import type { GameState, ParticipantId, RoundRecord } from "./types";

export const REVEAL_MIN_DELAY_MS = 500;
export const REVEAL_MAX_DELAY_MS = 3000;
export const COUNT_UP_DURATION_MS = 600;
export const AUTO_ADVANCE_MS = 1500;

/*
 * 참가자 1명의 심사 연출 순서: 런웨이 워킹 → 화면이 왼쪽으로 이동(카메라 이동) → 심사석에서 팻말 공개.
 * 런웨이는 문에서 원형 단까지 천천히 걸어 나와(약 2.4초) 포즈를 취하고 약 2초 서 있다가 끝난다(돌아가지 않는다).
 * 심사위원 공개 지연은 심사석이 화면에 다 들어온 뒤부터 잰다.
 * 워킹 비율(걷기 54.5%·포즈)은 app/globals.css의 runway-walk 키프레임과 맞춘다.
 */
/** 문에서 원형 단까지 걷는 시간과 원형 단에 서 있는 시간. */
export const RUNWAY_WALK_MS = 2400;
export const RUNWAY_STAND_MS = 2000;
/** 런웨이 장면 전체(워킹 + 정지). 이 시간이 지나면 심사석으로 넘어간다. */
export const RUNWAY_SCENE_MS = RUNWAY_WALK_MS + RUNWAY_STAND_MS;
/** 모델이 원형 단에 도착하는 시점(포즈·카메라 플래시 기준). */
export const RUNWAY_ARRIVE_MS = RUNWAY_WALK_MS;
/** 걷는 동안(걸음 흔들림을 켜는 구간). [시작, 끝] ms, 런웨이 장면 시작 기준 */
export const RUNWAY_STEP_WINDOWS: readonly (readonly [number, number])[] = [[0, RUNWAY_ARRIVE_MS]];
/** 런웨이와 심사석 사이 화면 이동 시간. app/globals.css의 .show-track transition과 같다. */
export const CAMERA_PAN_MS = 640;
/** 런웨이로 되돌아올 때 transitionend가 오지 않는 경우의 여유 시간. */
export const RETURN_PAN_FALLBACK_MARGIN_MS = 500;

/** 마지막 참가자와 동작 줄이기에서는 런웨이로 되돌아오는 이동을 하지 않는다. */
export function returnsToRunway(lookIndex: number, participantCount: number, reducedMotion: boolean): boolean {
  if (!Number.isInteger(participantCount) || participantCount < 1) {
    throw new RangeError("Participant count must be a positive integer.");
  }
  if (!Number.isInteger(lookIndex) || lookIndex < 0 || lookIndex >= participantCount) {
    throw new RangeError("Look index must be an integer within the participant list.");
  }
  return lookIndex < participantCount - 1 && !reducedMotion;
}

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
