const HOUR_MS = 60 * 60 * 1_000;

// These in-memory limits apply independently on each server instance.
const requestsByIp = new Map<string, number[]>();
let activeBattles = 0;
let nextCleanup = 0;

function readLimit(name: string, fallback: number): number {
  const limit = Number(process.env[name]?.trim() || fallback);
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError(`${name} must be a positive integer.`);
  }
  return limit;
}

export function acquireBattleSlot(ip: string): (() => void) | undefined {
  const maxConcurrentBattles = readLimit("JUDGE_MAX_CONCURRENT_BATTLES", 2);
  const maxRequestsPerHour = readLimit("JUDGE_RATE_LIMIT_PER_HOUR", 20);
  const now = Date.now();
  const cutoff = now - HOUR_MS;

  if (now >= nextCleanup) {
    for (const [clientIp, timestamps] of requestsByIp) {
      if (timestamps[timestamps.length - 1] <= cutoff) requestsByIp.delete(clientIp);
    }
    nextCleanup = now + HOUR_MS;
  }

  const recent = requestsByIp.get(ip)?.filter((timestamp) => timestamp > cutoff) ?? [];
  requestsByIp.set(ip, recent);
  if (recent.length >= maxRequestsPerHour) return;
  recent.push(now);

  if (activeBattles >= maxConcurrentBattles) return;
  activeBattles++;
  return () => { activeBattles--; };
}

export function resetBattleLimitsForTests(): void {
  requestsByIp.clear();
  activeBattles = 0;
  nextCleanup = 0;
}
