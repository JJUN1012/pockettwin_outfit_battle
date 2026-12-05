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
        <button type="button" onClick={onNext} className="ui-btn w-full text-lg">
          다음 주제
        </button>
      }
    >
      <div className="pt-1 text-center">
        <p className="ui-label text-rose">Standings</p>
        <h1 className="mt-1.5 font-display text-[1.9rem] font-bold">라운드 {round} 결과</h1>
        <p className="mt-1 text-sm text-ink-soft">지금까지의 누적 순위예요.</p>
      </div>
      <div className="mt-5">
        <StandingsList standings={standings} roundCount={round} />
      </div>
    </Screen>
  );
}
