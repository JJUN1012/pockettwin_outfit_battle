"use client";

import { useEffect, useSyncExternalStore } from "react";
import { getMuted, preload, setMusic, setMuted, subscribeMuted, unlockAudio } from "../../../lib/sound/engine";
import type { MusicId, SoundId } from "../../../lib/sound/manifest";
import type { Tone } from "./screen";

export function useMusic(id: MusicId | null) {
  useEffect(() => setMusic(id), [id]);
}

export function usePreloadSounds(ids: readonly SoundId[]) {
  useEffect(() => preload(ids), [ids]);
}

export function LobbyMusic() {
  useMusic("lobby");
  return null;
}

export function SoundUnlocker() {
  useEffect(() => {
    function removeListeners() {
      document.removeEventListener("pointerdown", unlockMouse, true);
      document.removeEventListener("pointerup", unlock, true);
      document.removeEventListener("keydown", unlock, true);
    }

    function unlock() {
      unlockAudio();
      removeListeners();
    }

    function unlockMouse(event: PointerEvent) {
      // Touch and pen gestures activate audio on pointerup.
      if (event.pointerType === "mouse") unlock();
    }

    document.addEventListener("pointerdown", unlockMouse, true);
    document.addEventListener("pointerup", unlock, true);
    document.addEventListener("keydown", unlock, true);
    return removeListeners;
  }, []);
  return null;
}

export function SoundToggle({ tone, className = "" }: { tone: Tone; className?: string }) {
  const muted = useSyncExternalStore(subscribeMuted, getMuted, () => false);
  return (
    <button
      type="button"
      aria-label={muted ? "소리 켜기" : "소리 끄기"}
      onClick={() => {
        unlockAudio();
        setMuted(!muted);
      }}
      className={`inline-flex size-9 shrink-0 items-center justify-center rounded-full ${tone === "dark" ? "bg-white/15" : "bg-ink/10"} ${className}`}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
        <path d="M3 9h4l5-4v14l-5-4H3z" />
        {muted ? <path d="m16 9 5 6m0-6-5 6" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6m3-9a8.5 8.5 0 0 1 0 12" />}
      </svg>
    </button>
  );
}
