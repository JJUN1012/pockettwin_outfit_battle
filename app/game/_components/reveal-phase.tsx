"use client";

import { useEffect, useState } from "react";
import { findOutfit } from "../../../data/outfits";
import { currentRound, currentTheme, roundNumber } from "../../../lib/game/flow";
import { participantRoundScore, returnsToRunway, startTotal } from "../../../lib/game/reveal";
import { STAGE_CURTAIN_OPEN_HOLD_MS, STAGE_CURTAIN_OPEN_MS, STAGE_CURTAIN_OPEN_RISE_MS } from "../../../lib/game/transitions";
import type { GameState } from "../../../lib/game/types";
import { setMusic } from "../../../lib/sound/engine";
import { EmoteBalloonLayer } from "./emote-reactions/emote-balloons";
import { useOptionalEmoteReactions } from "./emote-reactions/emote-provider";
import { ParticipantAvatar } from "./participant-avatar";
import { ParticipantReveal } from "./participant-reveal";
import { ThemeHud } from "./round-badge";
import { useMusic } from "./sound";
import { StageCurtain } from "./stage-curtain";
import { usePrefersReducedMotion } from "./use-count-up";

export function RevealPhase({ state, onDone }: { state: GameState; onDone: () => void }) {
  useMusic("backstage");
  const [index, setIndex] = useState(0);
  // 지금 참가자의 쇼 화면 틀. 참가자마다 다시 만들어지므로, 풍선 이모티콘 층은 바깥에 두고 이 틀 위치에 맞춰 겹친다
  // (참가자가 바뀌어도 떠 있던 풍선이 처음부터 다시 오르지 않는다).
  const [showFrame, setShowFrame] = useState<HTMLDivElement | null>(null);
  // 무대 커튼이 실제로 다 올라갔는지(animationend). 그 전에는 심사위원 리그를 만들지 않아 커튼 천이 끊기지 않게 한다.
  const [curtainRisen, setCurtainRisen] = useState(false);
  // 동작 줄이기에서는 커튼이 바로 열려 있으므로 첫 참가자도 기다리지 않는다.
  const reducedMotion = usePrefersReducedMotion();
  const openingMs = reducedMotion ? 0 : STAGE_CURTAIN_OPEN_MS;
  useEffect(() => {
    const timer = setTimeout(() => setMusic("show"), openingMs);
    return () => clearTimeout(timer);
  }, [openingMs]);
  const emotes = useOptionalEmoteReactions();
  const notifyShow = emotes?.notifyShow;
  const cancelPending = emotes?.cancelPending;
  const round = currentRound(state);
  if (!round) throw new Error("No round to reveal.");
  const subjectId = state.participants[index].participantId;
  const subjectKey = `${state.rounds.length}-${subjectId}`;

  // 이모티콘 반응: 참가자가 무대에 오르면 이번 참가자 동안 떠오른 이모티콘 목록을 비운다. 심사 연출을 떠나면 남은 반응 예약을 지운다.
  useEffect(() => {
    notifyShow?.({ type: "subject", key: subjectKey, subjectId });
  }, [notifyShow, subjectKey, subjectId]);
  useEffect(() => () => cancelPending?.(), [cancelPending]);

  const participant = state.participants[index];
  const ranking = participantRoundScore(round, participant.participantId);
  const outfit = findOutfit(ranking.outfitId);
  if (!outfit) throw new Error(`Unknown outfit ${ranking.outfitId}.`);
  const isLast = index === state.participants.length - 1;

  // 런웨이 순서: 지나간 참가자는 흐리게, 현재 참가자는 크게 + 아래 금색 점
  const lineup = (
    <ol
      className="mt-2.5 flex items-center justify-between px-1"
      aria-label={`${index + 1} / ${state.participants.length}번째 참가자`}
    >
      {state.participants.map((item, itemIndex) => (
        <li key={item.participantId} aria-hidden className="flex flex-col items-center gap-1">
          <ParticipantAvatar
            participant={item}
            size="sm"
            className={`h-7 w-7 text-sm transition ${
              itemIndex === index ? "scale-115" : itemIndex < index ? "opacity-30" : "opacity-70"
            }`}
          />
          <span className={`h-1 w-1 rounded-full ${itemIndex === index ? "bg-gold" : "bg-transparent"}`} />
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <ParticipantReveal
        key={participant.participantId}
        hud={<ThemeHud round={roundNumber(state)} title={currentTheme(state).title} tone="dark" />}
        lineup={lineup}
        participant={participant}
        lookNumber={index + 1}
        outfit={outfit}
        ranking={ranking}
        startTotal={startTotal(state, participant.participantId)}
        introDelayMs={index === 0 ? openingMs : 0}
        returnToRunway={returnsToRunway(index, state.participants.length, reducedMotion)}
        onShowFrame={setShowFrame}
        holdJuryRigs={!curtainRisen}
        onScoreShown={(judgeId, score) => notifyShow?.({ type: "score", key: `${subjectKey}-${judgeId}`, subjectId, score })}
        onScoresDone={(total) => notifyShow?.({ type: "done", key: subjectKey, subjectId, total })}
        onDone={() => (isLast ? onDone() : setIndex(index + 1))}
      />
      {emotes && <EmoteBalloonLayer frame={showFrame} />}
      {/* 무대 세팅 중 닫혀 있던 커튼이 위로 올라가 위쪽 장식 천 자리에 딸깍 고정된다
          (라운드마다 첫 참가자 앞에서 한 번, 이 화면이 살아 있는 동안 다시 내려오지 않는다). */}
      <StageCurtain
        mode="rise-to-valance"
        sound="curtainReveal"
        delayMs={STAGE_CURTAIN_OPEN_HOLD_MS}
        durationMs={STAGE_CURTAIN_OPEN_RISE_MS}
        onDone={() => setCurtainRisen(true)}
      />
    </>
  );
}
