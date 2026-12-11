import { MUSIC_FADE_MS, type MusicId, type SoundDef } from "./manifest";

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

function fadeDurationSec(durationMs = MUSIC_FADE_MS): number {
  return (Number.isFinite(durationMs) && durationMs > 0 ? durationMs : MUSIC_FADE_MS) / 1000;
}

export function musicFadeInSec(definition: SoundDef): number {
  return fadeDurationSec(definition.fadeInMs);
}

export function musicFadeOutSec(definition: SoundDef): number {
  return fadeDurationSec(definition.fadeOutMs);
}

export function equalPowerFadePoints(from: number, to: number, steps: number): number[] {
  return Array.from({ length: steps }, (_, index) => {
    if (index + 1 === steps || from === to) return to;
    const angle = ((index + 1) / steps) * (Math.PI / 2);
    return to > from
      ? from + (to - from) * Math.sin(angle)
      : to + (from - to) * Math.cos(angle);
  });
}
