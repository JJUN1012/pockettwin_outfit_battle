import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { DAILY_REWARD_LIMIT, gameRewardKey, kstDate, parseDailyRewards, remainingRewards, spendReward } from "./daily-rewards";

describe("daily rewards", () => {
  it("uses Korean time for the reset date", () => {
    expect(kstDate(new Date("2026-12-10T14:59:59Z"))).toBe("2026-12-10");
    expect(kstDate(new Date("2026-12-10T15:00:00Z"))).toBe("2026-12-11");
  });

  it("starts fresh for missing, broken or old records", () => {
    const fresh = { date: "2026-12-10", used: 0, games: [] };
    expect(parseDailyRewards(null, "2026-12-10")).toEqual(fresh);
    expect(parseDailyRewards("{oops", "2026-12-10")).toEqual(fresh);
    expect(parseDailyRewards(JSON.stringify({ date: "2026-12-09", used: 3, games: [] }), "2026-12-10")).toEqual(fresh);
    expect(parseDailyRewards(JSON.stringify({ date: "2026-12-10", used: 2.5, games: [] }), "2026-12-10")).toEqual(fresh);
  });

  it("clamps stored counts", () => {
    const parsed = parseDailyRewards(JSON.stringify({ date: "2026-12-10", used: 99, games: ["a", 3] }), "2026-12-10");
    expect(parsed.used).toBe(DAILY_REWARD_LIMIT);
    expect(parsed.games).toEqual(["a"]);
    expect(remainingRewards(parsed)).toBe(0);
  });

  it("spends one reward per game and never below zero", () => {
    let rewards = parseDailyRewards(null, "2026-12-10");
    expect(remainingRewards(rewards)).toBe(5);
    rewards = spendReward(rewards, "game-1");
    expect(remainingRewards(rewards)).toBe(4);
    expect(spendReward(rewards, "game-1")).toBe(rewards);
    for (let i = 2; i <= 8; i++) rewards = spendReward(rewards, `game-${i}`);
    expect(remainingRewards(rewards)).toBe(0);
  });

  it("gives different games different keys", () => {
    const a = createGame();
    expect(gameRewardKey(a)).toBe(gameRewardKey({ ...a }));
    expect(gameRewardKey(a)).not.toBe(gameRewardKey({ ...a, themeIds: [...a.themeIds].reverse() }));
  });
});
