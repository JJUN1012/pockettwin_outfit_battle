"use client";

import { currentTheme, roundNumber } from "../../../lib/game/flow";
import type { GameState } from "../../../lib/game/types";
import { RoundProgress } from "./round-badge";
import { Screen } from "./screen";

export function ThemePhase({ state, onStart }: { state: GameState; onStart: () => void }) {
  const theme = currentTheme(state);
  const round = roundNumber(state);
  return (
    <Screen
      center
      top={<div className="flex justify-center"><RoundProgress round={round} className="animate-pop-in" /></div>}
      bottom={
        <button type="button" onClick={onStart} className="pt-btn w-full animate-rise-in py-4 text-xl [animation-delay:1s]">
          코디 고르기
        </button>
      }
    >
      <section className="pt-card-gold relative animate-pop-in px-5 pb-8 pt-10 text-center [animation-delay:0.4s]">
        <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border-[3px] border-butter bg-white px-5 py-1 text-sm text-butter-deep">
          ROUND {round} THEME
        </span>
        <span className="absolute left-4 top-4 animate-sparkle text-2xl text-butter-deep" aria-hidden>✦</span>
        <span className="absolute bottom-4 right-5 animate-sparkle text-xl text-blush-deep [animation-delay:1.1s]" aria-hidden>✦</span>
        <p className="text-base text-foreground/60">이번 주제는…</p>
        <h1 className="mt-3 text-[2rem] leading-snug text-ink">{theme.title}</h1>
      </section>
    </Screen>
  );
}
