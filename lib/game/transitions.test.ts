import { expect, it } from "vitest";
import {
  remainingSeconds,
  STAGE_CURTAIN_OPEN_HOLD_MS,
  STAGE_CURTAIN_OPEN_MS,
  STAGE_CURTAIN_OPEN_RISE_MS,
  STANDINGS_COUNTDOWN_MS,
  THEME_CURTAIN_HOLD_MS,
  THEME_DISPLAY_MS,
} from "./transitions";

it("shows the theme for about five seconds and counts standings down from ten seconds", () => {
  expect(THEME_DISPLAY_MS).toBe(5000);
  expect(STANDINGS_COUNTDOWN_MS).toBe(10_000);
  expect(STAGE_CURTAIN_OPEN_MS).toBe(STAGE_CURTAIN_OPEN_HOLD_MS + STAGE_CURTAIN_OPEN_RISE_MS);
});

it("holds the closed curtain for about 0.9 seconds before every theme", () => {
  expect(THEME_CURTAIN_HOLD_MS).toBe(900);
});

it("rounds the remaining time up to whole seconds and never goes below zero", () => {
  expect(remainingSeconds(0, STANDINGS_COUNTDOWN_MS)).toBe(10);
  expect(remainingSeconds(1, STANDINGS_COUNTDOWN_MS)).toBe(10);
  expect(remainingSeconds(1000, STANDINGS_COUNTDOWN_MS)).toBe(9);
  expect(remainingSeconds(9001, STANDINGS_COUNTDOWN_MS)).toBe(1);
  expect(remainingSeconds(10_000, STANDINGS_COUNTDOWN_MS)).toBe(0);
  expect(remainingSeconds(12_000, STANDINGS_COUNTDOWN_MS)).toBe(0);
  expect(remainingSeconds(-50, STANDINGS_COUNTDOWN_MS)).toBe(10);
});
