/*
 * 심사 연출 이모티콘 반응(연출 전용, 저장하지 않음, 점수와 무관).
 * - 떠오르기 규칙(claimEmoteFloat): 참가자 한 명이 심사받는 동안 이모티콘 종류마다 처음 보낸 사람 것 하나만
 *   쇼 화면에 풍선으로 떠오른다. 같은 참가자 동안 같은 이모티콘은 누가 다시 보내도 뜨지 않는다(도배 방지).
 *   다음 참가자가 무대에 오르면 다시 비운다.
 * - 실제 다른 사용자는 없으므로(실시간 매칭은 후속 범위) 가상 상대 7명은 팻말 공개·연출 끝에 맞춰
 *   이 파일이 계획한 대로 이모티콘을 보낸다. 플레이어가 누를 이모티콘이 남도록 참가자 한 명에 몇 번만 보낸다.
 * 무작위가 필요한 함수는 모두 random 인자를 받는다(테스트에서 고정).
 */
import { emotesByMood, type EmoteId, type EmoteMood } from "../../data/emotes";
import type { Participant, ParticipantId } from "./types";

/** 화면에 동시에 떠 있는 풍선 최대 개수(참가자가 바뀌는 순간 앞 참가자 풍선이 남아 있을 수 있다). */
export const MAX_BALLOONS = 12;

/** 이번 참가자 동안 떠오른 이모티콘과 그것을 처음 보낸 사람. */
export type FloatedEmotes = ReadonlyMap<EmoteId, ParticipantId>;
export type BotEmote = { delayMs: number; senderId: ParticipantId; emoteId: EmoteId };
type Random = () => number;

const between = (random: Random, min: number, max: number) => min + random() * (max - min);
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

function bots(participants: readonly Participant[]): Participant[] {
  return participants.filter((participant) => !participant.isPlayer);
}

/**
 * 이모티콘을 띄울 수 있으면 그 사람을 기록한 새 목록을, 이번 참가자 동안 이미 떠오른 종류면 null을 돌려준다.
 */
export function claimEmoteFloat(floated: FloatedEmotes, emoteId: EmoteId, senderId: ParticipantId): FloatedEmotes | null {
  if (floated.has(emoteId)) return null;
  return new Map(floated).set(emoteId, senderId);
}

/** 팻말 점수(0~100)에 어울리는 분위기. */
export function moodForScore(score: number): EmoteMood {
  if (score >= 80) return "hype";
  if (score >= 50) return "good";
  return "meh";
}

/**
 * 팻말 하나가 공개됐을 때 가상 상대의 반응: 많아야 한 명이 이모티콘 하나. 아주 높거나 낮은 점수일수록 자주 반응한다.
 * 대상 본인은 아쉬운 점수에도 자기 코디를 깎아내리는 표정 대신 웃어넘긴다.
 */
export function planScoreReactions(
  participants: readonly Participant[],
  subjectId: ParticipantId,
  score: number,
  random: Random = Math.random,
): BotEmote[] {
  const list = bots(participants);
  const chance = score >= 90 ? 0.7 : score < 40 ? 0.5 : 0.35;
  if (!list.length || random() >= chance) return [];
  const mood = moodForScore(score);
  const sender = pick(random, list).participantId;
  const self = sender === subjectId;
  const pool = self && mood === "meh" ? emotesByMood("good").filter(({ id }) => id === "laugh" || id === "smile") : emotesByMood(mood);
  return [{ delayMs: between(random, 250, 1100), senderId: sender, emoteId: pick(random, pool).id }];
}

/** 참가자 연출이 끝났을 때(5명 공개): 대개 한 명이 박수, 고득점이면 가끔 한 명이 더 환호한다. */
export function planSubjectOutro(
  participants: readonly Participant[],
  subjectId: ParticipantId,
  total: number,
  random: Random = Math.random,
): BotEmote[] {
  const others = bots(participants).filter(({ participantId }) => participantId !== subjectId);
  if (!others.length) return [];
  const actions: BotEmote[] = [];
  if (random() < 0.8) actions.push({ delayMs: between(random, 200, 900), senderId: pick(random, others).participantId, emoteId: "clap" });
  if (total >= 420 && random() < 0.5) {
    const cheer = pick(random, emotesByMood("hype").filter(({ id }) => id !== "clap")).id;
    actions.push({ delayMs: between(random, 400, 1200), senderId: pick(random, others).participantId, emoteId: cheer });
  }
  return actions.sort((a, b) => a.delayMs - b.delayMs);
}

export type BalloonPlacement = { x: number; drift: number; durationMs: number; scale: number };

/** 풍선 이모티콘이 떠오를 자리(쇼 화면 폭 기준 %), 좌우 흔들림 방향·크기, 올라가는 시간. */
export function balloonPlacement(random: Random = Math.random): BalloonPlacement {
  return {
    x: between(random, 12, 88),
    drift: between(random, -1, 1),
    durationMs: Math.round(between(random, 2700, 3500)),
    scale: between(random, 0.9, 1.2),
  };
}
