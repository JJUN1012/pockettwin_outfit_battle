import type { MusicId } from "./manifest";

export type MusicRequest = { readonly id: MusicId };

// Keep the same request while its track loads or plays. A new request for a track
// previously left behind must have a different identity, even if its ID matches.
export function selectMusic(current: MusicRequest | null, id: MusicId | null): MusicRequest | null {
  if (id === null) return null;
  return current?.id === id ? current : { id };
}

export function musicLoopEnd(bufferDuration: number, trackDuration: number): number | undefined {
  if (bufferDuration > trackDuration + 0.005) return trackDuration;
}
