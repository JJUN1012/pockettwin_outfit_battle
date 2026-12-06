"use client";

import { useEffect, useRef, useState } from "react";
import { computeStandings } from "../../../lib/game/standings";
import { remainingSeconds, STAGE_CURTAIN_DROP_MS, STANDINGS_COUNTDOWN_MS } from "../../../lib/game/transitions";
import type { GameState } from "../../../lib/game/types";
import { playSfx } from "../../../lib/sound/engine";
import { RoundProgress } from "./round-badge";
import { Screen } from "./screen";
import { useMusic, usePreloadSounds } from "./sound";
import { StageCurtain } from "./stage-curtain";
import { STANDINGS_ROW_DELAY_MS, StandingsList } from "./standings-list";

const TOTAL_SECONDS = STANDINGS_COUNTDOWN_MS / 1000;
const NEXT_MUSIC = ["dressing"] as const;

/**
 * 라운드 1·2 결과: 버튼 없이 10초 타이머가 끝나면 위에서 커튼이 내려와 화면을 덮고,
 * 다 덮이면 다음 라운드 주제로 넘어간다(주제 화면은 닫힌 커튼에서 시작해 위로 열린다).
 */
export function StandingsPhase({ state, onNext }: { state: GameState; onNext: () => void }) {
  useMusic("standings");
  usePreloadSounds(NEXT_MUSIC);
  const standings = computeStandings(state);
  const rowCount = standings.length;
  const round = state.rounds.length;
  const [seconds, setSeconds] = useState(TOTAL_SECONDS);
  const [closing, setClosing] = useState(false);
  const advancedRef = useRef(false);

  // 커튼이 다 내려온 뒤 한 번만 다음 라운드로 넘어간다.
  function next() {
    if (advancedRef.current) return;
    advancedRef.current = true;
    onNext();
  }

  useEffect(() => {
    const startedAt = performance.now();
    const tick = setInterval(() => {
      setSeconds(remainingSeconds(performance.now() - startedAt, STANDINGS_COUNTDOWN_MS));
    }, 200);
    const countdownCues = [3, 2, 1].map((remaining) =>
      setTimeout(() => playSfx("countdown"), STANDINGS_COUNTDOWN_MS - remaining * 1000),
    );
    // 10초가 지나면 커튼을 내리고, 커튼이 다 내려온 뒤(animationend) 다음 라운드로 넘어간다.
    const timer = setTimeout(() => setClosing(true), STANDINGS_COUNTDOWN_MS);
    return () => {
      clearInterval(tick);
      countdownCues.forEach(clearTimeout);
      clearTimeout(timer);
      setClosing(false);
      // 화면이 숨겨졌다 돌아오면(뒤로·앞으로 가기) 타이머를 처음부터 다시 센다.
      setSeconds(TOTAL_SECONDS);
    };
  }, []);

  useEffect(() => {
    const timers = Array.from({ length: rowCount }, (_, index) =>
      setTimeout(() => playSfx("rankRow"), index * STANDINGS_ROW_DELAY_MS),
    );
    return () => timers.forEach(clearTimeout);
  }, [rowCount]);

  return (
    <Screen
      top={<div className="flex justify-center"><RoundProgress round={round} /></div>}
      bottom={
        <div className="flex w-full items-center gap-3 py-0.5 pl-4 pr-1.5">
          <p className="min-w-0 flex-1 font-display text-lg leading-tight">다음 라운드 시작까지</p>
          {/* 남은 초: 1초마다 줄어드는 고리 + 숫자 */}
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center" role="timer" aria-label={`${seconds}초 남음`}>
            <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90" aria-hidden>
              <circle cx="28" cy="28" r="24" fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="5" />
              <circle
                cx="28"
                cy="28"
                r="24"
                fill="none"
                stroke="var(--color-rose)"
                strokeWidth="5"
                strokeLinecap="round"
                pathLength={TOTAL_SECONDS}
                strokeDasharray={TOTAL_SECONDS}
                strokeDashoffset={TOTAL_SECONDS - seconds}
                className="transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
              />
            </svg>
            <span className="ui-numeral text-xl" aria-hidden>
              {seconds}
            </span>
          </div>
        </div>
      }
    >
      <div className="pt-1 text-center">
        <p className="ui-label text-rose">Standings</p>
        <h1 className="mt-1.5 font-display text-[1.9rem]">라운드 {round} 결과</h1>
        <p className="mt-1 text-sm text-ink-soft">지금까지의 누적 순위예요.</p>
      </div>
      <div className="mt-5">
        <StandingsList standings={standings} roundCount={round} />
      </div>
      {closing && <StageCurtain mode="drop" sound="curtainClose" durationMs={STAGE_CURTAIN_DROP_MS} onDone={next} />}
    </Screen>
  );
}
