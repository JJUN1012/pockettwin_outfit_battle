"use client";

import { currentTheme, roundNumber } from "../../../lib/game/flow";
import type { GameState } from "../../../lib/game/types";
import { RoundProgress } from "./round-badge";
import { Screen } from "./screen";

/** 주제 공개: 커튼이 걷힌 무대 위, 테두리 없는 주제 카드 */
export function ThemePhase({ state, onStart }: { state: GameState; onStart: () => void }) {
  const theme = currentTheme(state);
  const round = roundNumber(state);
  return (
    <Screen
      center
      tone="dark"
      curtain
      top={<div className="flex justify-center"><RoundProgress round={round} tone="dark" className="animate-fade-in" /></div>}
      bottom={
        <button type="button" onClick={onStart} className="ui-btn ui-btn-light w-full animate-rise-in text-lg [animation-delay:1.1s]">
          코디 고르기
        </button>
      }
    >
      <section className="relative mx-auto w-full max-w-[22rem] animate-rise-in text-center [animation-delay:0.25s]">
        <p className="ui-numeral text-[5.5rem] leading-none text-gold/90">{round}</p>
        <p className="ui-label mt-1 text-gold">Round {round} · Theme</p>
        <div className="relative mt-6 overflow-hidden rounded-[1.75rem] bg-white/[0.07] px-6 pb-9 pt-7 shadow-[0_24px_50px_-26px_rgba(0,0,0,0.8)]">
          {/* 대각선 밝은 면 */}
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,transparent_55%,rgba(255,255,255,0.05)_55%)]" aria-hidden />
          <p className="relative inline-flex rounded-full bg-gold px-3 py-1 font-display text-sm text-night">오늘의 주제</p>
          <h1 className="relative mt-4 animate-fade-in font-display text-[2rem] leading-snug [animation-delay:0.6s]">
            {theme.title}
          </h1>
        </div>
      </section>
    </Screen>
  );
}
