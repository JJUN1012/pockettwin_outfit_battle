"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { findEmote } from "../../../../data/emotes";
import { usePrefersReducedMotion } from "../use-count-up";
import { useEmoteReactions, type Balloon } from "./emote-provider";
import "./emote-reactions.css";

/**
 * 쇼 화면 틀(frame) 위에 그대로 겹치는 풍선 이모티콘 층. 누가 이모티콘을 보내면(이번 참가자 동안 처음 나온 종류일 때만)
 * 무대 높이에서 떠올라 헬륨 풍선처럼 흔들리며 올라가 사라진다.
 * 틀은 참가자마다 새로 만들어지지만 이 층은 바깥에 남아 있어서, 참가자가 바뀌어도 떠 있던 풍선이 처음부터 다시 오르지 않는다.
 * 틀의 화면 위치를 따라가며(fixed), 틀처럼 둥근 모서리로 풍선을 잘라 낸다. 커튼(z-50)보다 아래에 둔다. 누름은 모두 통과시킨다.
 */
export function EmoteBalloonLayer({ frame }: { frame: HTMLElement | null }) {
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!frame) return;
    const update = () => {
      const { left, top, width, height } = frame.getBoundingClientRect();
      setRect((previous) =>
        previous && previous.left === left && previous.top === top && previous.width === width && previous.height === height
          ? previous
          : { left, top, width, height },
      );
    };
    // ResizeObserver는 observe 직후 한 번 알려 주므로 처음 위치도 여기서 정해진다.
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    observer.observe(document.documentElement);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [frame]);
  if (!rect) return null;
  return (
    <div className="emote-balloon-layer" style={rect} aria-hidden>
      <Balloons />
    </div>
  );
}

function Balloons() {
  const { balloons } = useEmoteReactions();
  const reducedMotion = usePrefersReducedMotion();
  return (
    <>
      {balloons.map((balloon) => (
        <FloatingEmote key={balloon.id} balloon={balloon} reducedMotion={reducedMotion} />
      ))}
    </>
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
