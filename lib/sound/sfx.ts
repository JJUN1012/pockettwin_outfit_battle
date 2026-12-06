import { SFX_LATE_LIMIT_MS } from "./manifest";

export function isSfxOnTime(requestedAt: number, readyAt: number): boolean {
  return readyAt - requestedAt <= SFX_LATE_LIMIT_MS;
}
