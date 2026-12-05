import { expect, it } from "vitest";
import { drawOpponents, OPPONENTS, PLAYER_AVATAR } from "./opponents";

it.each([0, 0.999])("draws seven distinct opponents with random value %f", (random) => {
  const drawn = drawOpponents(7, () => random);

  expect(new Set(drawn).size).toBe(7);
  expect(drawn.every((opponent) => OPPONENTS.includes(opponent))).toBe(true);
  expect(drawn[0]).toBe(OPPONENTS[Math.floor(random * OPPONENTS.length)]);
});

it("registers twelve opponents and a player with distinct emoji and colors", () => {
  expect(drawOpponents(12, () => 0)).toEqual(OPPONENTS);
  const avatars = [PLAYER_AVATAR, ...OPPONENTS.map(({ avatar }) => avatar)];
  expect(new Set(avatars.map(({ emoji }) => emoji)).size).toBe(13);
  expect(new Set(avatars.map(({ color }) => color)).size).toBe(13);
  expect(avatars.every(({ color }) => /^#[0-9a-f]{6}$/.test(color))).toBe(true);
});

it.each([0, -1, 1.5, 13, NaN, Infinity])("rejects an invalid draw count of %f", (count) => {
  expect(() => drawOpponents(count)).toThrow(RangeError);
});
