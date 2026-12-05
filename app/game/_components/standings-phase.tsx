"use client";

import { computeStandings } from "../../../lib/game/standings";
import type { GameState } from "../../../lib/game/types";
import { RoundProgress } from "./round-badge";
import { Screen } from "./screen";
import { StandingsList } from "./standings-list";

export function StandingsPhase({ state, onNext }: { state: GameState; onNext: () => void }) {
  const standings = computeStandings(state);
  const round = state.rounds.length;
  return (
    <Screen
      top={<div className="flex justify-center"><RoundProgress round={round} /></div>}
      bottom={
        <button type="button" onClick={onNext} className="pt-btn w-full py-3.5 text-xl">
          다음 주제
        </button>
      }
    >
      <div className="text-center">
        <h1 className="text-[2.1rem] text-lav-600">라운드 {round} 결과</h1>
        <p className="text-sm text-foreground/60">지금까지의 누적 순위예요.</p>
      </div>
      <h2 className="pt-divider mb-2.5 mt-4 text-base">RANKING</h2>
      <StandingsList standings={standings} roundCount={round} />
    </Screen>
  );
}
