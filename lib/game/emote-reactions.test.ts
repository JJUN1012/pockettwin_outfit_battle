import { describe, expect, it } from "vitest";
import { EMOTES, findEmote, type EmoteId } from "../../data/emotes";
import { createGame } from "./create";
import {
  balloonPlacement,
  claimEmoteFloat,
  moodForScore,
  planScoreReactions,
  planSubjectOutro,
  type BotEmote,
  type FloatedEmotes,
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

describe("claimEmoteFloat", () => {
  it("floats each emote kind once per subject, for whoever sent it first", () => {
    let floated: FloatedEmotes = new Map();
    const first = claimEmoteFloat(floated, "clap", "p3");
    expect(first).not.toBeNull();
    floated = first!;
    expect(floated.get("clap")).toBe("p3");

    // Someone else, or the same sender, sending the same emote again does not float it.
    expect(claimEmoteFloat(floated, "clap", "p1")).toBeNull();
    expect(claimEmoteFloat(floated, "clap", "p3")).toBeNull();

    // A different emote still floats.
    const second = claimEmoteFloat(floated, "fire", "p1");
    expect(second?.get("fire")).toBe("p1");
    expect(second?.get("clap")).toBe("p3");
  });

  it("does not change the list it was given", () => {
    const floated: FloatedEmotes = new Map();
    claimEmoteFloat(floated, "love", "p2");
    expect(floated.size).toBe(0);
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

  it("places balloons inside the stage", () => {
    for (let seed = 1; seed < 40; seed++) {
      const placement = balloonPlacement(lcg(seed));
      expect(placement.x).toBeGreaterThanOrEqual(12);
      expect(placement.x).toBeLessThanOrEqual(88);
      expect(placement.durationMs).toBeGreaterThanOrEqual(3600);
      expect(placement.durationMs).toBeLessThanOrEqual(4500);
    }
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

  it("leaves most emotes free for the player during one subject", () => {
    // One subject: five paddles and the outro. Count the emote kinds bots would float.
    let total = 0;
    const runs = 300;
    for (let seed = 1; seed <= runs; seed++) {
      const random = lcg(seed);
      let floated: FloatedEmotes = new Map();
      const actions = [
        ...[92, 75, 60, 88, 35].flatMap((score) => planScoreReactions(participants, bot.participantId, score, random)),
        ...planSubjectOutro(participants, bot.participantId, 350, random),
      ];
      for (const { emoteId, senderId } of actions) floated = claimEmoteFloat(floated, emoteId as EmoteId, senderId) ?? floated;
      expect(floated.size).toBeLessThanOrEqual(7);
      total += floated.size;
    }
    expect(total / runs).toBeLessThan(4);
  });
});
