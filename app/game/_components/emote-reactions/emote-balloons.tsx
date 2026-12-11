"use client";

import { useLayoutEffect, useRef } from "react";
import { findEmote } from "../../../../data/emotes";
import { usePrefersReducedMotion } from "../use-count-up";
import { useOptionalEmoteReactions, type Balloon } from "./emote-provider";
import "./emote-reactions.css";

/**
 * 풍선 이모티콘 층. 누가 이모티콘을 보내면(이번 참가자 동안 처음 나온 종류일 때만) 무대 높이에서 떠올라
 * 헬륨 풍선처럼 흔들리며 올라가 사라진다.
 * 런웨이·심사석 장면 안에서 배경과 캐릭터(모델·심사위원) 사이에 그려, 캐릭터를 지날 때는 캐릭터 뒤로 지나간다.
 * 두 장면 모두에 같은 풍선을 그린다(장면은 쇼 화면 폭만큼 떨어져 있어 한 번에 하나만 보이고, 화면 이동 때는 장면과 함께 움직인다).
 * 참가자가 바뀌어 장면이 다시 만들어져도 지난 시간만큼 앞당겨 그리므로 풍선이 처음부터 다시 오르지 않는다.
 * 이모티콘 반응이 없는 화면에서는 아무것도 그리지 않는다. 누름은 모두 통과시킨다.
 */
export function EmoteBalloons() {
  const emotes = useOptionalEmoteReactions();
  const reducedMotion = usePrefersReducedMotion();
  if (!emotes) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {emotes.balloons.map((balloon) => (
        <FloatingEmote key={balloon.id} balloon={balloon} reducedMotion={reducedMotion} />
      ))}
    </div>
  );
}

function FloatingEmote({ balloon, reducedMotion }: { balloon: Balloon; reducedMotion: boolean }) {
  const riseRef = useRef<HTMLDivElement>(null);
  const swayRef = useRef<HTMLSpanElement>(null);
  const emote = findEmote(balloon.emoteId);
  // 다시 그려져도 풍선이 처음부터 다시 오르지 않게, 이미 지난 시간만큼 애니메이션을 앞당긴다.
  useLayoutEffect(() => {
    const elapsed = Math.max(0, performance.now() - balloon.createdAt);
    for (const element of [riseRef.current, swayRef.current]) {
      if (element) element.style.animationDelay = `${-elapsed}ms`;
    }
  }, [balloon.createdAt]);
  if (!emote) return null;
  return (
    <div
      ref={riseRef}
      className={reducedMotion ? "emote-balloon-still" : "emote-balloon-rise"}
      style={{ left: `${balloon.x}%`, animationDuration: `${reducedMotion ? 900 : balloon.durationMs}ms` }}
    >
      <span
        ref={swayRef}
        className={reducedMotion ? "emote-balloon-body" : "emote-balloon-body emote-balloon-sway"}
        style={{
          ["--drift" as string]: `${balloon.drift * 14}px`,
          ["--tilt" as string]: `${balloon.drift * -9}deg`,
          ["--scale" as string]: balloon.scale,
          animationDuration: `${Math.round(balloon.durationMs / 2.2)}ms`,
        }}
      >
        <span className="emote-balloon-char">{emote.char}</span>
        <span className="emote-balloon-string" />
      </span>
    </div>
  );
}
