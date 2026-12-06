"use client";

import { useEffect } from "react";
import { computeStandings, podiumGroups, type Standing } from "../../../lib/game/standings";
import type { GameState } from "../../../lib/game/types";
import { playSfx, setMusic } from "../../../lib/sound/engine";
import { PODIUM_MUSIC_DELAY_MS } from "../../../lib/sound/manifest";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { Screen } from "./screen";
import { useMusic, usePreloadSounds } from "./sound";
import { StandingsList } from "./standings-list";

const STEPS = [
  { key: "second", label: "2", height: "h-20", face: "from-[#eef0f6] to-[#aab3c8]", delay: 0.4 },
  { key: "first", label: "1", height: "h-28", face: "from-[#f8ebc8] to-[#c9a35c]", delay: 0.8 },
  { key: "third", label: "3", height: "h-14", face: "from-[#f5dccb] to-[#b9784d]", delay: 0 },
] as const;
const AVATAR_DELAY_SEC = 0.3;
const NEXT_MUSIC = ["podium"] as const;

function Crown() {
  return (
    <svg viewBox="0 0 32 20" className="h-4 w-7 animate-float text-gold" aria-hidden>
      <path d="M2 18 L4 5 L11 11 L16 2 L21 11 L28 5 L30 18 Z" fill="currentColor" />
      <circle cx="4" cy="5" r="2" fill="#f2e5c6" />
      <circle cx="16" cy="2" r="2" fill="#f2e5c6" />
      <circle cx="28" cy="5" r="2" fill="#f2e5c6" />
    </svg>
  );
}

function PodiumStep({ standings, step }: { standings: Standing[]; step: (typeof STEPS)[number] }) {
  const hasPlacement = standings.length > 0;
  const avatarDelay = step.delay + AVATAR_DELAY_SEC;
  const isWinner = step.key === "first";
  useEffect(() => {
    if (!hasPlacement) return;
    const timer = setTimeout(() => {
      if (isWinner) {
        playSfx("winner");
        playSfx("confetti");
      } else playSfx("podiumPlace");
    }, avatarDelay * 1000);
    return () => clearTimeout(timer);
  }, [avatarDelay, hasPlacement, isWinner]);

  return (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-end">
      <div className="mb-2 flex flex-wrap items-end justify-center gap-1">
        {standings.map(({ participant, total }) => (
          <div
            key={participant.participantId}
            className="flex min-w-0 animate-pop-in flex-col items-center"
            style={{ animationDelay: `${avatarDelay}s` }}
          >
            {step.key === "first" && <Crown />}
            <ParticipantAvatar
              participant={participant}
              size="lg"
              className={standings.length > 1 ? "h-11 w-11 text-2xl" : "h-14 w-14 text-3xl"}
            />
            <ParticipantName participant={participant} className="mt-1 max-w-[5.5rem] truncate text-center font-display text-xs" />
            <span className="ui-numeral text-sm text-gold-soft">{total}</span>
          </div>
        ))}
      </div>
      <div
        className={`relative flex w-full animate-rise-in items-start justify-center rounded-t-xl bg-gradient-to-b pt-1.5 shadow-[inset_0_2px_0_rgba(255,255,255,0.6)] ${step.height} ${step.face}`}
        style={{ animationDelay: `${step.delay}s` }}
      >
        <span className="ui-numeral text-4xl text-white/90 drop-shadow-[0_2px_2px_rgba(0,0,0,0.25)]">{step.label}</span>
      </div>
    </div>
  );
}

export function PodiumPhase({ state, onHome }: { state: GameState; onHome: () => void }) {
  useMusic(null);
  usePreloadSounds(NEXT_MUSIC);
  useEffect(() => {
    const timer = setTimeout(() => setMusic("podium"), PODIUM_MUSIC_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const standings = computeStandings(state);
  const groups = podiumGroups(standings);
  return (
    <Screen
      tone="dark"
      curtain
      bottom={
        <button
          type="button"
          onClick={() => {
            playSfx("home");
            onHome();
          }}
          className="ui-btn ui-btn-light w-full text-lg"
        >
          처음으로
        </button>
      }
    >
      <div className="pt-14 text-center">
        <p className="ui-label text-gold">Grand Finale</p>
        <h1 className="mt-1.5 font-display text-[2.2rem]">최종 결과</h1>
      </div>
      <section className="podium-stage mt-5 rounded-[1.75rem] px-3 pt-8">
        <div className="relative flex items-end gap-1.5">
          {STEPS.map((step) => (
            <PodiumStep key={step.key} step={step} standings={groups[step.key]} />
          ))}
        </div>
      </section>
      <h2 className="ui-rule ui-label mb-2.5 mt-7 text-gold">Final ranking</h2>
      <StandingsList standings={standings} roundCount={state.rounds.length} tone="dark" />
    </Screen>
  );
}
