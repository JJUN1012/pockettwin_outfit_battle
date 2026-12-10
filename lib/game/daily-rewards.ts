/*
 * 일일 보상 횟수(하루 5번). 게임을 끝까지 마쳐 시상대에 오르면 1번 쓴다. 한국 시간 자정에 다시 채워진다.
 * 서버 없이 이 기기의 localStorage에만 둔다(서버 계정·실제 보상 지급은 후속 범위). 점수·순위와 무관하다.
 * 같은 게임으로 두 번 쓰지 않도록(시상대 새로고침·심사 연출 다시 보기) 게임 키를 기록한다.
 */
import type { GameState } from "./types";

export const DAILY_REWARD_LIMIT = 5;
export const DAILY_REWARD_KEY = "pockettwin-daily-rewards";
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const MAX_REMEMBERED_GAMES = 20;

export type DailyRewards = { date: string; used: number; games: string[] };

/** 한국 시간(UTC+9) 기준 날짜 YYYY-MM-DD. */
export function kstDate(now: Date): string {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 저장 값을 읽는다. 형식이 틀렸거나 날짜가 지났으면 오늘 새 기록으로 본다. */
export function parseDailyRewards(raw: string | null, today: string): DailyRewards {
  const fresh: DailyRewards = { date: today, used: 0, games: [] };
  if (!raw) return fresh;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return fresh;
    const { date, used, games } = value as Record<string, unknown>;
    if (date !== today || typeof used !== "number" || !Number.isInteger(used) || !Array.isArray(games)) return fresh;
    return {
      date: today,
      used: Math.min(DAILY_REWARD_LIMIT, Math.max(0, used)),
      games: games.filter((game): game is string => typeof game === "string").slice(-MAX_REMEMBERED_GAMES),
    };
  } catch {
    return fresh;
  }
}

export function remainingRewards(rewards: DailyRewards): number {
  return Math.max(0, DAILY_REWARD_LIMIT - rewards.used);
}

/** 게임 하나를 끝냈을 때 1번 쓴다. 이미 쓴 게임이거나 남은 횟수가 없으면 그대로 돌려준다. */
export function spendReward(rewards: DailyRewards, gameKey: string): DailyRewards {
  if (rewards.games.includes(gameKey) || remainingRewards(rewards) === 0) return rewards;
  return { date: rewards.date, used: rewards.used + 1, games: [...rewards.games, gameKey].slice(-MAX_REMEMBERED_GAMES) };
}

/** 게임마다 다른 키: 뽑힌 주제 3개와 참가자 이름. */
export function gameRewardKey(state: Pick<GameState, "themeIds" | "participants">): string {
  return `${state.themeIds.join(",")}|${state.participants.map(({ name }) => name).join(",")}`;
}

// ───────── 브라우저 저장소 ─────────
const listeners = new Set<() => void>();

function read(now: Date): DailyRewards {
  try {
    return parseDailyRewards(window.localStorage.getItem(DAILY_REWARD_KEY), kstDate(now));
  } catch {
    return { date: kstDate(now), used: 0, games: [] };
  }
}

/** 오늘 남은 보상 횟수(브라우저에서만). */
export function loadRemainingRewards(now = new Date()): number {
  if (typeof window === "undefined") return DAILY_REWARD_LIMIT;
  return remainingRewards(read(now));
}

/** 게임을 마쳤을 때 부른다. 같은 게임으로는 한 번만 줄어든다. */
export function recordGameReward(state: Pick<GameState, "themeIds" | "participants">, now = new Date()): void {
  if (typeof window === "undefined") return;
  const current = read(now);
  const next = spendReward(current, gameRewardKey(state));
  if (next === current) return;
  try {
    window.localStorage.setItem(DAILY_REWARD_KEY, JSON.stringify(next));
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

export function subscribeRewards(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  listeners.add(onChange);
  const onStorage = (event: StorageEvent) => {
    if (event.key === DAILY_REWARD_KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}
