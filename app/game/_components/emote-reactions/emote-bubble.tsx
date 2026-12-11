import { useLayoutEffect, useRef } from "react";
import { findEmote } from "../../../../data/emotes";
import { EMOTE_BUBBLE_MS } from "../../../../lib/game/emote-reactions";
import type { ParticipantId } from "../../../../lib/game/types";
import { usePrefersReducedMotion } from "../use-count-up";
import { useOptionalEmoteReactions } from "./emote-provider";
import "./emote-reactions.css";

export function EmoteBubble({ participantId, align }: { participantId: ParticipantId; align: "start" | "center" | "end" }) {
  const bubble = useOptionalEmoteReactions()?.bubbles.get(participantId);
  const reducedMotion = usePrefersReducedMotion();
  const bubbleRef = useRef<HTMLSpanElement>(null);

  // 참가자가 바뀌어도 보낸 시점부터 잰 애니메이션을 이어 간다.
  useLayoutEffect(() => {
    if (bubble && bubbleRef.current) {
      bubbleRef.current.style.animationDelay = `${-Math.max(0, performance.now() - bubble.sentAt)}ms`;
    }
  }, [bubble]);

  if (!bubble) return null;
  const emote = findEmote(bubble.emoteId);
  if (!emote) return null;

  return (
    <span
      key={bubble.seq}
      ref={bubbleRef}
      className="emote-bubble pointer-events-none z-10"
      data-align={align}
      data-reduced-motion={reducedMotion}
      style={{ animationDuration: `${EMOTE_BUBBLE_MS}ms` }}
      aria-hidden
    >
      <span className="emote-bubble-tail" />
      {emote.char}
    </span>
  );
}
