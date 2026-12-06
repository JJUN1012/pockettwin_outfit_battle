"use client";

import { useEffect, useEffectEvent, useRef, useState, type AnimationEvent } from "react";
import { currentTheme, roundNumber } from "../../../lib/game/flow";
import {
  SCREEN_SLIDE_OUT_MS,
  THEME_CURTAIN_HOLD_MS,
  THEME_CURTAIN_RISE_MS,
  THEME_DISPLAY_MS,
} from "../../../lib/game/transitions";
import type { GameState } from "../../../lib/game/types";
import { playSfx, setMusic } from "../../../lib/sound/engine";
import { RoundProgress } from "./round-badge";
import { Screen } from "./screen";
import { useMusic } from "./sound";
import { StageCurtain } from "./stage-curtain";
import { usePrefersReducedMotion } from "./use-count-up";

/**
 * 주제 공개: 닫힌 커튼이 위로 올라가 위쪽 장식 천 자리에 고정되며 주제가 드러난다.
 * 내려앉은 커튼은 0.9초 멈춰 있다가 올라가 주제를 조금 늦게 보여 준다(긴장감).
 * 커튼이 다 열린 뒤 주제를 5초 보여 주고, 화면이 오른쪽으로 밀려 나가며 자동으로 코디 고르기로 넘어간다(버튼 없음).
 */
export function ThemePhase({ state, onStart }: { state: GameState; onStart: () => void }) {
  useMusic(null);
  const theme = currentTheme(state);
  const round = roundNumber(state);
  const reducedMotion = usePrefersReducedMotion();
  // 동작 줄이기에서는 커튼이 바로 열려 있으므로 내용도 지연 없이 보여 준다.
  const curtainHoldMs = reducedMotion ? 0 : THEME_CURTAIN_HOLD_MS;
  const curtainOpenMs = reducedMotion ? 0 : curtainHoldMs + THEME_CURTAIN_RISE_MS;
  const titleDelayMs = curtainOpenMs - 200;
  /** 커튼이 다 올라가 고정된 뒤(animationend)부터 주제 표시 5초를 잰다. */
  const [opened, setOpened] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const startedRef = useRef(false);

  function start() {
    if (startedRef.current) return;
    startedRef.current = true;
    onStart();
  }
  const startFromTimer = useEffectEvent(start);

  useEffect(() => {
    const timer = setTimeout(() => playSfx("roundStart"), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => playSfx("themeReveal"), Math.max(0, titleDelayMs));
    return () => clearTimeout(timer);
  }, [titleDelayMs]);

  function openCurtain() {
    setOpened(true);
    setMusic("dressing");
  }

  // 주제를 5초 보여 준 뒤 화면을 오른쪽으로 밀어낸다(동작 줄이기에서는 밀지 않고 바로 넘어간다).
  useEffect(() => {
    if (!opened) return;
    const timer = setTimeout(() => {
      if (reducedMotion) startFromTimer();
      else {
        playSfx("slide");
        setLeaving(true);
      }
    }, THEME_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [opened, reducedMotion]);

  // 밀려 나가는 애니메이션이 끝나면(animationend) 넘어간다. 이벤트가 오지 않을 때를 위한 여유 타이머.
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(startFromTimer, SCREEN_SLIDE_OUT_MS + 500);
    return () => clearTimeout(timer);
  }, [leaving]);

  // 화면이 숨겨졌다 돌아오면(뒤로·앞으로 가기) 커튼부터 다시 시작하므로 상태도 되돌린다.
  useEffect(
    () => () => {
      setOpened(false);
      setLeaving(false);
    },
    [],
  );

  function handleFrameAnimationEnd(event: AnimationEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && event.animationName === "screen-slide-out-right") start();
  }

  return (
    <Screen
      center
      tone="dark"
      frameStyle={
        leaving
          ? { animation: `screen-slide-out-right ${SCREEN_SLIDE_OUT_MS}ms cubic-bezier(0.55, 0, 0.8, 0.4) both` }
          : undefined
      }
      onFrameAnimationEnd={handleFrameAnimationEnd}
      // 올라간 커튼의 아랫단이 위쪽 장식 천(curtain)과 같은 자리·같은 모양으로 겹쳐 고정된다.
      curtain
      top={<div className="flex justify-center"><RoundProgress round={round} tone="dark" /></div>}
      bottom={
        <div className="flex w-full items-center gap-3 px-2 py-1.5" role="timer" aria-label="잠시 후 코디 고르기로 넘어가요">
          <span className="shrink-0 text-sm text-cream/70">잠시 후 코디 고르기</span>
          <div className="ui-track flex-1 bg-white/10">
            {/* 커튼이 다 열린 뒤 5초 동안 줄어든다(동작 줄이기에서는 줄어들지 않고 가득 찬 채로 둔다). */}
            <span
              className="block w-full bg-gold"
              style={opened && !reducedMotion ? { animation: `theme-countdown ${THEME_DISPLAY_MS}ms linear both` } : undefined}
            />
          </div>
        </div>
      }
    >
      <section
        className="relative mx-auto w-full max-w-[22rem] animate-rise-in text-center"
        style={{ animationDelay: `${curtainHoldMs + THEME_CURTAIN_RISE_MS * 0.4}ms` }}
      >
        <p className="ui-numeral text-[5.5rem] leading-none text-gold/90">{round}</p>
        <p className="ui-label mt-1 text-gold">Round {round} · Theme</p>
        <div className="relative mt-6 overflow-hidden rounded-[1.75rem] bg-white/[0.07] px-6 pb-9 pt-7 shadow-[0_24px_50px_-26px_rgba(0,0,0,0.8)]">
          {/* 대각선 밝은 면 */}
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,transparent_55%,rgba(255,255,255,0.05)_55%)]" aria-hidden />
          <p className="relative inline-flex rounded-full bg-gold px-3 py-1 font-display text-sm text-night">오늘의 주제</p>
          <h1
            className="relative mt-4 animate-fade-in font-display text-[2rem] leading-snug"
            style={{ animationDelay: `${titleDelayMs}ms` }}
          >
            {theme.title}
          </h1>
        </div>
      </section>
      <StageCurtain
        mode="rise-to-valance"
        sound="curtainTheme"
        delayMs={THEME_CURTAIN_HOLD_MS}
        durationMs={THEME_CURTAIN_RISE_MS}
        onDone={openCurtain}
      />
    </Screen>
  );
}
