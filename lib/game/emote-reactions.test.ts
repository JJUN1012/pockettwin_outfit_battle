import { describe, expect, it } from "vitest";
import { EMOTES, findEmote } from "../../data/emotes";
import { createGame } from "./create";
import {
  clearEmoteBubble,
  EMOTE_BUBBLE_MS,
  moodForScore,
  planScoreReactions,
  planSubjectOutro,
  setEmoteBubble,
  type BotEmote,
  type EmoteBubble,
  type EmoteBubbles,
} from "./emote-reactions";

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

function expectValid(actions: BotEmote[]) {
  for (let i = 1; i < actions.length; i++) expect(actions[i].delayMs).toBeGreaterThanOrEqual(actions[i - 1].delayMs);
  for (const action of actions) {
    expect(action.senderId).not.toBe(player.participantId);
    expect(participants.some(({ participantId }) => participantId === action.senderId)).toBe(true);
    expect(findEmote(action.emoteId)).toBeDefined();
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

describe("emote bubbles", () => {
  const clap: EmoteBubble = { emoteId: "clap", sentAt: 100, seq: 1 };
  const otherClap: EmoteBubble = { emoteId: "clap", sentAt: 150, seq: 2 };

  it("replaces the sender's bubble and preserves other senders and the original map", () => {
    const original: EmoteBubbles = new Map([["p1", clap], ["p2", otherClap]]);
    const fire: EmoteBubble = { emoteId: "fire", sentAt: 200, seq: 3 };
    const next = setEmoteBubble(original, "p1", fire);
    expect(next.size).toBe(2);
    expect(next.get("p1")).toBe(fire);
    expect(next.get("p2")).toBe(otherClap);
    expect(original.get("p1")).toBe(clap);
  });

  it("replaces a bubble when the sender repeats the same emote", () => {
    const repeated = { ...clap, sentAt: 200, seq: 3 };
    const next = setEmoteBubble(new Map([["p1", clap]]), "p1", repeated);
    expect(next.get("p1")).toBe(repeated);
  });

  it("only clears the sender's matching sequence", () => {
    const repeated = { ...clap, sentAt: 200, seq: 3 };
    const current: EmoteBubbles = new Map([["p1", repeated], ["p2", otherClap]]);
    expect(clearEmoteBubble(current, "p1", clap.seq)).toBe(current);
    const cleared = clearEmoteBubble(current, "p1", repeated.seq);
    expect(cleared.has("p1")).toBe(false);
    expect(cleared.get("p2")).toBe(otherClap);
    expect(current.get("p1")).toBe(repeated);
  });

  it("shows a bubble for four seconds", () => {
    expect(EMOTE_BUBBLE_MS).toBe(4000);
  });
});

describe("helpers", () => {
  it("maps paddle scores to moods", () => {
    expect(moodForScore(95)).toBe("hype");
    expect(moodForScore(80)).toBe("hype");
    expect(moodForScore(79)).toBe("good");
    expect(moodForScore(50)).toBe("good");
    expect(moodForScore(49)).toBe("meh");
  });
});

describe("bot plans", () => {
  it("only lets bots send emotes, in time order", () => {
    for (let seed = 1; seed < 30; seed++) {
      const random = lcg(seed);
      expectValid(planScoreReactions(participants, bot.participantId, 20 + seed * 2, random));
      expectValid(planSubjectOutro(participants, player.participantId, 300 + seed * 5, random));
    }
  });

  it("sends at most one emote per paddle, after the paddle", () => {
    for (let seed = 1; seed < 60; seed++) {
      const actions = planScoreReactions(participants, player.participantId, 96, lcg(seed));
      expect(actions.length).toBeLessThanOrEqual(1);
      for (const action of actions) expect(action.delayMs).toBeGreaterThanOrEqual(250);
    }
  });

  it("does not let a bot send sad emotes about its own low score", () => {
    for (let seed = 1; seed < 60; seed++) {
      for (const action of planScoreReactions(participants, bot.participantId, 20, lcg(seed))) {
        if (action.senderId === bot.participantId) expect(findEmote(action.emoteId)?.mood).not.toBe("meh");
      }
    }
  });

  it("claps at the end with the subject excluded", () => {
    let claps = 0;
    for (let seed = 1; seed < 60; seed++) {
      const actions = planSubjectOutro(participants, bot.participantId, 450, lcg(seed));
      expect(actions.length).toBeLessThanOrEqual(2);
      expect(actions.every(({ senderId }) => senderId !== bot.participantId)).toBe(true);
      if (actions.some(({ emoteId }) => emoteId === "clap")) claps++;
    }
    expect(claps).toBeGreaterThan(30);
  });
});
