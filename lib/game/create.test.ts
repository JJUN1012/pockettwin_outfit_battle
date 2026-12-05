import { expect, it } from "vitest";
import { OPPONENTS, PLAYER_AVATAR } from "../../data/opponents";
import { canStartGame, createGame, roundOutfitIds } from "./create";
import type { RoundRecord } from "./types";

const picks: RoundRecord["picks"] = {
  p8: "outfit-08", p6: "outfit-06", p4: "outfit-04", p2: "outfit-02",
  p7: "outfit-07", p5: "outfit-05", p3: "outfit-03", p1: "outfit-01",
};

it("starts a matching game with the player, seven opponents and three distinct themes", () => {
  expect(canStartGame()).toBe(true);
  expect(createGame(() => 0)).toEqual({
    version: 1,
    participants: [
      { participantId: "p1", isPlayer: true, name: "나", avatar: PLAYER_AVATAR },
      ...OPPONENTS.slice(0, 7).map((opponent, index) => ({
        ...opponent, participantId: `p${index + 2}`, isPlayer: false,
      })),
    ],
    themeIds: ["cheer-second", "dino-last-supper", "alien-interview-late"],
    rounds: [],
    phase: "matching",
  });
});

it("returns the picks in participant order", () => {
  expect(roundOutfitIds(picks)).toEqual([
    "outfit-01", "outfit-02", "outfit-03", "outfit-04", "outfit-05", "outfit-06", "outfit-07", "outfit-08",
  ]);
});

it("rejects an empty pick slot", () => {
  expect(() => roundOutfitIds({ ...picks, p1: undefined })).toThrow(/p1/);
});

it("rejects duplicate outfits", () => {
  expect(() => roundOutfitIds({ ...picks, p1: picks.p8 })).toThrow(/unique/);
});
