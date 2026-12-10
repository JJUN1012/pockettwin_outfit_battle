/*
 * 심사 연출 공유 채팅(연출 전용, 저장하지 않음, 점수와 무관).
 * 실제 다른 사용자는 없으므로(실시간 매칭은 후속 범위) 가상 상대 7명은 팻말 공개·참가자 등장에 맞춰
 * 이 파일이 계획한 대로 이모티콘과 짧은 말을 보낸다. 화면은 계획표(지연 ms)를 받아 시간에 맞춰 띄우기만 한다.
 * 무작위가 필요한 함수는 모두 random 인자를 받는다(테스트에서 고정).
 */
import { emotesByMood, type EmoteId, type EmoteMood } from "../../data/emotes";
import type { Participant, ParticipantId } from "./types";

/** 같은 이모티콘을 다시 보낼 수 있을 때까지의 시간. 가상 상대도 이 간격을 지킨다. */
export const EMOTE_COOLDOWN_MS = 1000;
export const MAX_MESSAGES = 150;
export const MAX_TEXT_LENGTH = 60;
/** 화면에 동시에 떠 있는 풍선 이모티콘 최대 개수. 넘으면 가장 오래된 것부터 지운다. */
export const MAX_BALLOONS = 24;

export type ChatPayload = { kind: "text"; text: string } | { kind: "emote"; emoteId: EmoteId };
export type BotAction = { delayMs: number; senderId: ParticipantId } & ChatPayload;
type Random = () => number;

const between = (random: Random, min: number, max: number) => min + random() * (max - min);
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))];

function bots(participants: readonly Participant[]): Participant[] {
  return participants.filter((participant) => !participant.isPlayer);
}

/** 남은 쿨타임(ms). 쓴 적이 없거나 다 지났으면 0. */
export function cooldownRemaining(lastUsedAt: number | undefined, now: number, cooldownMs = EMOTE_COOLDOWN_MS): number {
  if (lastUsedAt === undefined) return 0;
  return Math.max(0, lastUsedAt + cooldownMs - now);
}

/** 보낼 글: 앞뒤 공백을 지우고 연속 공백을 하나로, 최대 길이로 자른다. 빈 글이면 null. */
export function normalizeChatText(text: string): string | null {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return null;
  return Array.from(clean).slice(0, MAX_TEXT_LENGTH).join("");
}

/** 팻말 점수(0~100)에 어울리는 분위기. */
export function moodForScore(score: number): EmoteMood {
  if (score >= 80) return "hype";
  if (score >= 50) return "good";
  return "meh";
}

const LINES = {
  hype: ["와 대박", "이건 1등각인데요", "미쳤다 ㅋㅋㅋ", "심사위원님 눈 높으시네", "찢었다…", "오늘의 베스트 룩"],
  good: ["오 괜찮다", "센스 좋네요", "무난하게 잘 나왔다", "색 조합 예뻐요", "나쁘지 않은데요?"],
  meh: ["음… 아쉽", "심사위원 너무해 ㅠ", "주제랑 살짝 멀었나", "다음엔 더 잘할 거예요", "힝 ㅠㅠ"],
  selfIntro: ["떨린다…", "제발 ㅠㅠ", "제 코디 나왔다!", "잘 봐주세요 🙏", "두근두근"],
  selfHigh: ["앗싸!!", "감사합니다 심사위원님 ㅠㅠ", "됐다 ㅋㅋㅋ"],
  selfLow: ["ㅋㅋㅋ 망했다", "괜찮아… 다음 라운드가 있어", "흑"],
  hello: ["다들 화이팅!", "안녕하세요~", "이번 판 재밌겠다", "다들 코디 뭐 골랐어요?"],
  outroHigh: ["와 고득점이다", "점수 엄청 높네요", "박수 드립니다"],
  outro: ["수고하셨어요!", "다음 분 기대돼요", "좋았어요"],
  reply: ["ㅋㅋㅋ 맞아요", "인정합니다", "오 그러네요", "저도요!", "ㅎㅎ", "그쵸그쵸"],
  replyQuestion: ["음… 글쎄요?", "저는 잘 모르겠어요 ㅋㅋ", "아마도요!", "좋은 질문이네요 ㅎㅎ"],
  replyHello: ["안녕하세요!", "반가워요~", "하이하이 👋"],
} as const;

/** 참가자 화면이 나타날 때: 대상이 가상 상대면 그 사람이 한마디, 가끔 다른 사람이 응원·인사. */
export function planSubjectIntro(
  participants: readonly Participant[],
  subjectId: ParticipantId,
  random: Random = Math.random,
): BotAction[] {
  const actions: BotAction[] = [];
  const others = bots(participants).filter(({ participantId }) => participantId !== subjectId);
  const subject = participants.find(({ participantId }) => participantId === subjectId);
  if (subject && !subject.isPlayer && random() < 0.6) {
    actions.push({ delayMs: between(random, 400, 1500), senderId: subjectId, kind: "text", text: pick(random, LINES.selfIntro) });
  }
  if (others.length && random() < 0.45) {
    const sender = pick(random, others).participantId;
    const first = subjectId === participants[0]?.participantId;
    actions.push({ delayMs: between(random, 700, 2600), senderId: sender, kind: "text", text: pick(random, first ? LINES.hello : LINES.good) });
  }
  return sorted(actions);
}

/**
 * 팻말 하나가 공개됐을 때 가상 상대의 반응. 높거나 낮은 점수일수록 반응이 많다.
 * 이모티콘을 여러 번 보내면 쿨타임(1초)보다 길게 띄운다. 대상 본인은 아쉬운 점수에도 자기 코디를 깎아내리는 표정 대신 웃어넘긴다.
 */
export function planScoreReactions(
  participants: readonly Participant[],
  subjectId: ParticipantId,
  score: number,
  random: Random = Math.random,
): BotAction[] {
  const mood = moodForScore(score);
  const chance = score >= 90 ? 0.5 : score < 40 ? 0.35 : 0.2;
  const actions: BotAction[] = [];
  for (const bot of bots(participants)) {
    if (random() >= chance) continue;
    const self = bot.participantId === subjectId;
    const start = between(random, 250, 1100);
    if (random() < 0.18) {
      const lines = self ? (mood === "meh" ? LINES.selfLow : LINES.selfHigh) : LINES[mood];
      actions.push({ delayMs: start, senderId: bot.participantId, kind: "text", text: pick(random, lines) });
      continue;
    }
    const pool = self && mood === "meh" ? emotesByMood("good").filter(({ id }) => id === "laugh" || id === "smile") : emotesByMood(mood);
    const emoteId = pick(random, pool).id;
    const repeats = 1 + Math.floor(random() * (score >= 90 ? 3 : 2));
    let at = start;
    for (let i = 0; i < repeats; i++) {
      actions.push({ delayMs: at, senderId: bot.participantId, kind: "emote", emoteId });
      at += EMOTE_COOLDOWN_MS + between(random, 60, 450);
    }
  }
  return sorted(actions).slice(0, 8);
}

/** 참가자 연출이 끝났을 때(5명 공개): 박수 몇 번과 가끔 한마디. */
export function planSubjectOutro(
  participants: readonly Participant[],
  subjectId: ParticipantId,
  total: number,
  random: Random = Math.random,
): BotAction[] {
  const actions: BotAction[] = [];
  const others = bots(participants).filter(({ participantId }) => participantId !== subjectId);
  const clappers = Math.min(others.length, 1 + Math.floor(random() * 3));
  const shuffled = [...others].sort(() => random() - 0.5);
  for (let i = 0; i < clappers; i++) {
    actions.push({ delayMs: between(random, 200, 1100), senderId: shuffled[i].participantId, kind: "emote", emoteId: "clap" });
  }
  if (others.length && random() < (total >= 420 ? 0.6 : 0.25)) {
    actions.push({ delayMs: between(random, 400, 1300), senderId: pick(random, others).participantId, kind: "text", text: pick(random, total >= 420 ? LINES.outroHigh : LINES.outro) });
  }
  return sorted(actions);
}

/** 플레이어가 글을 보냈을 때: 가끔 한 명이 답한다(인사·질문이면 더 자주). */
export function planReplyToPlayer(participants: readonly Participant[], text: string, random: Random = Math.random): BotAction[] {
  const others = bots(participants);
  if (!others.length) return [];
  const hello = /안녕|하이|ㅎㅇ|반가/.test(text);
  const question = /[?？]/.test(text);
  const chance = hello ? 0.85 : question ? 0.6 : 0.35;
  if (random() >= chance) return [];
  const lines = hello ? LINES.replyHello : question ? LINES.replyQuestion : LINES.reply;
  return [{ delayMs: between(random, 1100, 2600), senderId: pick(random, others).participantId, kind: "text", text: pick(random, lines) }];
}

/** 플레이어가 이모티콘을 보냈을 때: 가끔 한 명이 같은 이모티콘으로 따라 한다. */
export function planEchoEmote(participants: readonly Participant[], emoteId: EmoteId, random: Random = Math.random): BotAction[] {
  const others = bots(participants);
  if (!others.length || random() >= 0.22) return [];
  return [{ delayMs: between(random, 450, 1300), senderId: pick(random, others).participantId, kind: "emote", emoteId }];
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

function sorted(actions: BotAction[]): BotAction[] {
  return actions.sort((a, b) => a.delayMs - b.delayMs);
}
