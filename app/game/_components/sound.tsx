"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { getMuted, getVolume, preload, setMusic, setMuted, setVolume, subscribeMuted, subscribeVolume, unlockAudio } from "../../../lib/sound/engine";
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
  const volume = useSyncExternalStore(subscribeVolume, getVolume, () => 1);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const anchor = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const slider = useRef<HTMLSpanElement>(null);
  const percent = Math.round(volume * 100);
  const dark = tone === "dark";

  function closePanel() {
    setOpen(false);
    button.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    slider.current?.focus();

    // 바깥을 누르면 닫기만 한다. 누른 곳(채팅 입력·버튼 등)의 클릭과 초점은 그대로 둔다.
    function onOutsidePointerDown(event: PointerEvent) {
      if (anchor.current?.contains(event.target as Node)) return;
      setOpen(false);
    }

    // 초점이 볼륨 막대 쪽에 있을 때만 초점을 버튼으로 돌려준다. 다른 곳(채팅 등)에 있으면 닫기만 한다.
    function onEscape(event: globalThis.KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (anchor.current?.contains(document.activeElement)) {
        event.preventDefault();
        closePanel();
      } else {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", onOutsidePointerDown, true);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("pointerdown", onOutsidePointerDown, true);
      document.removeEventListener("keydown", onEscape);
    };
  }, [open]);

  function updateFromPointer(event: ReactPointerEvent<HTMLSpanElement>) {
    const { bottom, height } = event.currentTarget.getBoundingClientRect();
    if (height > 0) setVolume((bottom - event.clientY) / height);
  }

  function onSliderKeyDown(event: KeyboardEvent<HTMLSpanElement>) {
    let next: number;
    switch (event.key) {
      case "ArrowUp":
      case "ArrowRight": next = percent + 5; break;
      case "ArrowDown":
      case "ArrowLeft": next = percent - 5; break;
      case "PageUp": next = percent + 10; break;
      case "PageDown": next = percent - 10; break;
      case "Home": next = 0; break;
      case "End": next = 100; break;
      default: return;
    }
    event.preventDefault();
    setVolume(next / 100);
  }

  return (
    <span className={`inline-flex shrink-0 ${className}`}>
      <span ref={anchor} className="relative inline-flex">
        <button
          ref={button}
          type="button"
          aria-label="볼륨 조절"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            unlockAudio();
            if (open) closePanel();
            else setOpen(true);
          }}
          className={`inline-flex size-9 items-center justify-center rounded-full ${dark ? "bg-white/15" : "bg-ink/10"}`}
        >
          <SpeakerIcon muted={muted} volume={volume} />
        </button>
        <span
          id={panelId}
          hidden={!open}
          className={`absolute top-[calc(100%+0.5rem)] left-1/2 z-50 h-40 w-11 -translate-x-1/2 flex-col items-center rounded-full border py-2 shadow-lg ${open ? "flex" : "hidden"} ${dark ? "border-white/15 bg-night/85 text-cream backdrop-blur-md" : "border-ink/10 bg-cream text-ink"}`}
        >
          <span aria-hidden className="text-[0.65rem] font-semibold tabular-nums">{percent}%</span>
          <span
            ref={slider}
            role="slider"
            aria-label="볼륨"
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={muted || volume === 0 ? "음소거" : `볼륨 ${percent}%`}
            tabIndex={0}
            onPointerDown={(event) => {
              if (!event.isPrimary || event.button !== 0) return;
              event.currentTarget.focus();
              event.currentTarget.setPointerCapture(event.pointerId);
              updateFromPointer(event);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) updateFromPointer(event);
            }}
            onPointerUp={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) updateFromPointer(event);
            }}
            onKeyDown={onSliderKeyDown}
            className="relative my-2 w-8 flex-1 touch-none cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-gold"
          >
            <span aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 rounded-full bg-current/20">
              <span className="absolute inset-x-0 bottom-0 rounded-full bg-gold" style={{ height: `${percent}%` }} />
              <span className="absolute left-1/2 size-3 -translate-x-1/2 translate-y-1/2 rounded-full bg-gold ring-1 ring-current/30" style={{ bottom: `${percent}%` }} />
            </span>
          </span>
          <button
            type="button"
            aria-label={muted ? "소리 켜기" : "소리 끄기"}
            onClick={() => setMuted(!muted)}
            className="inline-flex size-7 items-center justify-center rounded-full hover:bg-current/10 focus-visible:outline-2 focus-visible:outline-gold"
          >
            <SpeakerIcon muted={muted} volume={volume} className="size-4" />
          </button>
        </span>
      </span>
    </span>
  );
}

function SpeakerIcon({ muted, volume, className = "size-5" }: { muted: boolean; volume: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M3 9h4l5-4v14l-5-4H3z" />
      {muted || volume === 0
        ? <path d="m16 9 5 6m0-6-5 6" />
        : <path d={volume <= 0.5 ? "M15.5 9a4.2 4.2 0 0 1 0 6" : "M15.5 9a4.2 4.2 0 0 1 0 6m3-9a8.5 8.5 0 0 1 0 12"} />}
    </svg>
  );
}
