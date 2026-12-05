"use client";

import { currentTheme, roundNumber } from "../../../lib/game/flow";
import type { GameState } from "../../../lib/game/types";
import { RoundProgress } from "./round-badge";
import { Screen } from "./screen";

/** 주제 공개: 커튼이 걷힌 무대 위 초대장 카드 */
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
        {/* 금색 가는 선 액자 */}
        <div className="relative mt-6 rounded-[1.6rem] border border-gold/45 p-1.5">
          <div className="rounded-[1.25rem] border border-gold/25 bg-white/[0.03] px-6 pb-9 pt-8">
            <p className="text-sm text-cream/60">오늘의 주제</p>
            <h1 className="mt-3 animate-fade-in font-display text-[1.95rem] font-bold leading-snug [animation-delay:0.6s]">
              {theme.title}
            </h1>
          </div>
        </div>
      </section>
    </Screen>
  );
}
