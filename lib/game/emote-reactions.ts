/*
 * 심사 연출 이모티콘 반응(연출 전용, 저장하지 않음, 점수와 무관).
 * - 보낸 사람마다 가장 최근 이모티콘 하나를 프로필 말풍선에 4초간 보여 준다. 보내는 횟수에는 제한이 없다.
 * - 가상 상대 7명은 팻말 공개와 코디 연출 마무리에 맞춰 이모티콘을 보낸다.
 * 무작위가 필요한 함수는 모두 random 인자를 받는다(테스트에서 고정).
 */
import { emotesByMood, type EmoteId, type EmoteMood } from "../../data/emotes";
import type { Participant, ParticipantId } from "./types";

export const EMOTE_BUBBLE_MS = 4000;
export type EmoteBubble = { emoteId: EmoteId; sentAt: number; seq: number };
export type EmoteBubbles = ReadonlyMap<ParticipantId, EmoteBubble>;
export type BotEmote = { delayMs: number; senderId: ParticipantId; emoteId: EmoteId };
type Random = () => number;

const between = (random: Random, min: number, max: number) => min + random() * (max - min);
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

function bots(participants: readonly Participant[]): Participant[] {
  return participants.filter((participant) => !participant.isPlayer);
}

/** 보낸 사람의 말풍선을 이번 이모티콘으로 바꾼 새 Map을 돌려준다. */
export function setEmoteBubble(bubbles: EmoteBubbles, senderId: ParticipantId, bubble: EmoteBubble): EmoteBubbles {
  return new Map(bubbles).set(senderId, bubble);
}

/** 만료 시점에 같은 말풍선이 남아 있을 때만 지운다. */
export function clearEmoteBubble(bubbles: EmoteBubbles, senderId: ParticipantId, seq: number): EmoteBubbles {
  if (bubbles.get(senderId)?.seq !== seq) return bubbles;
  const next = new Map(bubbles);
  next.delete(senderId);
  return next;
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
