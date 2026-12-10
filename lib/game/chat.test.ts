import { describe, expect, it } from "vitest";
import { EMOTES, findEmote } from "../../data/emotes";
import {
  balloonPlacement,
  cooldownRemaining,
  EMOTE_COOLDOWN_MS,
  MAX_TEXT_LENGTH,
  moodForScore,
  normalizeChatText,
  planEchoEmote,
  planReplyToPlayer,
  planScoreReactions,
  planSubjectIntro,
  planSubjectOutro,
  type BotAction,
} from "./chat";
import { createGame } from "./create";

/** Deterministic pseudo-random sequence for reproducible plans. */
function lcg(seed: number) {
  let state = Math.imul(seed, 2654435761) >>> 0;
  const next = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  // The first outputs of nearby seeds are close together; skip them.
  for (let i = 0; i < 4; i++) next();
  return next;
}

const participants = createGame().participants;
const player = participants.find(({ isPlayer }) => isPlayer)!;
const bot = participants.find(({ isPlayer }) => !isPlayer)!;

function expectValid(actions: BotAction[]) {
  for (let i = 1; i < actions.length; i++) expect(actions[i].delayMs).toBeGreaterThanOrEqual(actions[i - 1].delayMs);
  for (const action of actions) {
    expect(action.senderId).not.toBe(player.participantId);
    expect(participants.some(({ participantId }) => participantId === action.senderId)).toBe(true);
    if (action.kind === "emote") expect(findEmote(action.emoteId)).toBeDefined();
    else expect(action.text.length).toBeGreaterThan(0);
  }
}

describe("emotes", () => {
  it("has 10 unique emotes with a clap, smile and sad face", () => {
    expect(EMOTES).toHaveLength(10);
    expect(new Set(EMOTES.map(({ id }) => id)).size).toBe(10);
    expect(new Set(EMOTES.map(({ char }) => char)).size).toBe(10);
    for (const id of ["clap", "smile", "sad"]) expect(findEmote(id)).toBeDefined();
  });
});

describe("chat helpers", () => {
  it("reports the remaining emote cooldown", () => {
    expect(cooldownRemaining(undefined, 5000)).toBe(0);
    expect(cooldownRemaining(1000, 1400)).toBe(EMOTE_COOLDOWN_MS - 400);
    expect(cooldownRemaining(1000, 1000 + EMOTE_COOLDOWN_MS)).toBe(0);
    expect(cooldownRemaining(1000, 9000)).toBe(0);
  });

  it("normalizes chat text", () => {
    expect(normalizeChatText("   ")).toBeNull();
    expect(normalizeChatText("  안녕   하세요 ")).toBe("안녕 하세요");
    expect(Array.from(normalizeChatText("가".repeat(100))!)).toHaveLength(MAX_TEXT_LENGTH);
  });

  it("maps paddle scores to moods", () => {
    expect(moodForScore(95)).toBe("hype");
    expect(moodForScore(80)).toBe("hype");
    expect(moodForScore(79)).toBe("good");
    expect(moodForScore(50)).toBe("good");
    expect(moodForScore(49)).toBe("meh");
  });

  it("places balloons inside the stage", () => {
    for (let seed = 1; seed < 40; seed++) {
      const placement = balloonPlacement(lcg(seed));
      expect(placement.x).toBeGreaterThanOrEqual(12);
      expect(placement.x).toBeLessThanOrEqual(88);
      expect(placement.durationMs).toBeGreaterThanOrEqual(2700);
      expect(placement.durationMs).toBeLessThanOrEqual(3500);
    }
  });
});

describe("bot plans", () => {
  it("only lets bots speak, in time order", () => {
    for (let seed = 1; seed < 30; seed++) {
      const random = lcg(seed);
      expectValid(planSubjectIntro(participants, bot.participantId, random));
      expectValid(planScoreReactions(participants, bot.participantId, 20 + seed * 2, random));
      expectValid(planSubjectOutro(participants, player.participantId, 300 + seed * 5, random));
      expectValid(planReplyToPlayer(participants, "안녕하세요?", random));
      expectValid(planEchoEmote(participants, "clap", random));
    }
  });

  it("keeps each bot's repeated emotes at least a cooldown apart", () => {
    for (let seed = 1; seed < 50; seed++) {
      const actions = planScoreReactions(participants, player.participantId, 96, lcg(seed));
      const lastAt = new Map<string, number>();
      for (const action of actions) {
        if (action.kind !== "emote") continue;
        const key = `${action.senderId}:${action.emoteId}`;
        const previous = lastAt.get(key);
        if (previous !== undefined) expect(action.delayMs - previous).toBeGreaterThanOrEqual(EMOTE_COOLDOWN_MS);
        lastAt.set(key, action.delayMs);
      }
      expect(actions.length).toBeLessThanOrEqual(8);
    }
  });

  it("reacts after the paddle, never instantly", () => {
    for (let seed = 1; seed < 30; seed++) {
      for (const action of planScoreReactions(participants, player.participantId, 85, lcg(seed))) {
        expect(action.delayMs).toBeGreaterThanOrEqual(250);
      }
    }
  });

  it("does not let a bot send sad emotes about its own low score", () => {
    for (let seed = 1; seed < 60; seed++) {
      for (const action of planScoreReactions(participants, bot.participantId, 20, lcg(seed))) {
        if (action.senderId === bot.participantId && action.kind === "emote") {
          expect(findEmote(action.emoteId)?.mood).not.toBe("meh");
        }
      }
    }
  });

  it("claps at the end with the subject excluded", () => {
    for (let seed = 1; seed < 30; seed++) {
      const actions = planSubjectOutro(participants, bot.participantId, 450, lcg(seed));
      expect(actions.some((action) => action.kind === "emote" && action.emoteId === "clap")).toBe(true);
      expect(actions.every(({ senderId }) => senderId !== bot.participantId)).toBe(true);
    }
  });

  it("answers greetings more often than plain chat", () => {
    let greetings = 0;
    let plain = 0;
    for (let seed = 1; seed <= 200; seed++) {
      greetings += planReplyToPlayer(participants, "안녕!", lcg(seed)).length;
      plain += planReplyToPlayer(participants, "오늘 코디 좋다", lcg(seed)).length;
    }
    expect(greetings).toBeGreaterThan(plain);
  });
});
