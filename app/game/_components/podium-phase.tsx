"use client";

import { computeStandings, podiumGroups, type Standing } from "../../../lib/game/standings";
import type { GameState } from "../../../lib/game/types";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { Screen } from "./screen";
import { StandingsList } from "./standings-list";

const STEPS = [
  { key: "second", label: "2", height: "h-20", color: "from-[#e6eaf5] to-[#b7c0d8]", delay: 0.4 },
  { key: "first", label: "1", height: "h-28", color: "from-[#fff1c2] to-[#f7c94b]", delay: 0.8 },
  { key: "third", label: "3", height: "h-14", color: "from-[#fde3d2] to-[#e8a77c]", delay: 0 },
] as const;

function PodiumStep({ standings, step }: { standings: Standing[]; step: (typeof STEPS)[number] }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center justify-end">
      <div className="mb-1.5 flex flex-wrap items-end justify-center gap-1">
        {standings.map(({ participant, total }) => (
          <div
            key={participant.participantId}
            className="flex min-w-0 animate-pop-in flex-col items-center"
            style={{ animationDelay: `${step.delay + 0.3}s` }}
          >
            {step.key === "first" && <span className="animate-sparkle text-xl" aria-hidden>👑</span>}
            <ParticipantAvatar
              participant={participant}
              size="lg"
              className={standings.length > 1 ? "h-11 w-11 text-2xl" : "h-14 w-14 text-3xl"}
            />
            <ParticipantName participant={participant} className="mt-0.5 max-w-[5.5rem] truncate text-center text-xs" />
            <span className="pt-pill px-1.5 py-0 text-[10px] text-lav-600 tabular-nums">{total}점</span>
          </div>
        ))}
      </div>
      <div
        className={`flex w-full animate-rise-in items-start justify-center rounded-t-[1.1rem] border-[3px] border-b-0 border-white bg-gradient-to-b pt-1 shadow-[inset_0_4px_0_rgba(255,255,255,0.6)] ${step.height} ${step.color}`}
        style={{ animationDelay: `${step.delay}s` }}
      >
        <span className="text-4xl text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.12)]">{step.label}</span>
      </div>
    </div>
  );
}

export function PodiumPhase({ state, onHome }: { state: GameState; onHome: () => void }) {
  const standings = computeStandings(state);
  const groups = podiumGroups(standings);
  return (
    <Screen
      bottom={
        <button type="button" onClick={onHome} className="pt-btn pt-btn-gold w-full py-3.5 text-xl">
          처음으로
        </button>
      }
    >
      <h1 className="pt-4 text-center text-[2.4rem] text-lav-600">
        <span className="inline-block animate-sparkle text-butter-deep" aria-hidden>✦</span> 최종 결과{" "}
        <span className="inline-block animate-sparkle text-blush-deep [animation-delay:1s]" aria-hidden>✦</span>
      </h1>
      <section className="stage-wall mt-4 overflow-hidden rounded-[1.75rem] border-[3px] border-white px-2 pt-6 shadow-[0_10px_28px_rgba(128,98,214,0.2)]">
        <div className="flex items-end gap-1.5">
          {STEPS.map((step) => (
            <PodiumStep key={step.key} step={step} standings={groups[step.key]} />
          ))}
        </div>
      </section>
      <h2 className="pt-divider mb-2.5 mt-6 text-base">FINAL RANKING</h2>
      <StandingsList standings={standings} roundCount={state.rounds.length} />
    </Screen>
  );
}
