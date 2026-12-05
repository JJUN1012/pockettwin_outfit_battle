import { afterEach, expect, it, vi } from "vitest";
import { acquireBattleSlot, resetBattleLimitsForTests } from "./battle-limit";

afterEach(() => {
  vi.unstubAllEnvs();
  resetBattleLimitsForTests();
});

it("allows 30 requests per IP per hour by default", () => {
  vi.stubEnv("JUDGE_MAX_CONCURRENT_BATTLES", undefined);
  vi.stubEnv("JUDGE_RATE_LIMIT_PER_HOUR", undefined);
  const ip = "192.0.2.1";

  for (let count = 0; count < 30; count++) {
    const release = acquireBattleSlot(ip);
    expect(release).toBeTypeOf("function");
    release?.();
  }
  expect(acquireBattleSlot(ip)).toBeUndefined();
});
