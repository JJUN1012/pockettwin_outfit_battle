"use client";

import { useState } from "react";
import { findOutfit } from "../../../data/outfits";
import { currentRound, currentTheme, roundNumber } from "../../../lib/game/flow";
import { participantRoundScore, startTotal } from "../../../lib/game/reveal";
import type { GameState } from "../../../lib/game/types";
import { ParticipantAvatar } from "./participant-avatar";
import { ParticipantReveal } from "./participant-reveal";
import { ThemeHud } from "./round-badge";

export function RevealPhase({ state, onDone }: { state: GameState; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const round = currentRound(state);
  if (!round) throw new Error("No round to reveal.");

  const participant = state.participants[index];
  const ranking = participantRoundScore(round, participant.participantId);
  const outfit = findOutfit(ranking.outfitId);
  if (!outfit) throw new Error(`Unknown outfit ${ranking.outfitId}.`);
  const isLast = index === state.participants.length - 1;

  const hud = (
    <>
      <ThemeHud round={roundNumber(state)} title={currentTheme(state).title} tone="dark" />
      {/* 런웨이 순서: 지나간 참가자는 흐리게, 현재 참가자는 금색 테 */}
      <ol
        className="mt-2.5 flex items-center justify-between px-1"
        aria-label={`${index + 1} / ${state.participants.length}번째 참가자`}
      >
        {state.participants.map((item, itemIndex) => (
          <li key={item.participantId} aria-hidden className="flex flex-col items-center gap-0.5">
            <ParticipantAvatar
              participant={item}
              size="sm"
              className={`h-7 w-7 text-sm transition ${
                itemIndex === index ? "scale-110 ring-[1.5px] ring-gold ring-offset-2 ring-offset-night" : itemIndex < index ? "opacity-30" : "opacity-70"
              }`}
            />
          </li>
        ))}
      </ol>
    </>
  );

  return (
    <ParticipantReveal
      key={participant.participantId}
      hud={hud}
      participant={participant}
      lookNumber={index + 1}
      outfit={outfit}
      ranking={ranking}
      startTotal={startTotal(state, participant.participantId)}
      onDone={() => (isLast ? onDone() : setIndex(index + 1))}
    />
  );
}
