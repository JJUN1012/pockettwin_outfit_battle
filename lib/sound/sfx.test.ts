import { expect, it } from "vitest";
import { isSfxOnTime } from "./sfx";

it.each([[399, true], [400, true], [401, false]])(
  "allows playback after %i ms: %s",
  (elapsedMs, expected) => {
    const requestedAt = 1_000;
    expect(isSfxOnTime(requestedAt, requestedAt + elapsedMs)).toBe(expected);
  },
);
