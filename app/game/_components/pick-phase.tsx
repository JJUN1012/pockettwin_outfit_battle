"use client";

import { useEffect, useRef, useState } from "react";
import { findOutfit, outfitLabel, OUTFITS } from "../../../data/outfits";
import { currentRound, currentTheme, nextEmptySeat, roundNumber } from "../../../lib/game/flow";
import { PARTICIPANT_COUNT, type GameState, type ParticipantId } from "../../../lib/game/types";
import { OutfitImage } from "./outfit-image";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { ThemeHud } from "./round-badge";
import { Screen } from "./screen";
import { usePrefersReducedMotion } from "./use-count-up";

export function PickPhase({
  state,
  onPick,
  onFillEmpty,
  onStartJudging,
}: {
  state: GameState;
  onPick: (participantId: ParticipantId, outfitId: string) => void;
  onFillEmpty: () => void;
  onStartJudging: () => void;
}) {
  const picks = currentRound(state)?.picks ?? {};
  const [selected, setSelected] = useState<ParticipantId>(() => nextEmptySeat(picks) ?? "p1");
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);
  const seatRefs = useRef(new Map<ParticipantId, HTMLButtonElement>());

  const filledCount = Object.values(picks).filter(Boolean).length;
  const allFilled = filledCount === PARTICIPANT_COUNT;
  const selectedParticipant = state.participants.find(({ participantId }) => participantId === selected);
  const ownerByOutfit = new Map(
    state.participants.flatMap((participant) => {
      const outfitId = picks[participant.participantId];
      return outfitId ? [[outfitId, participant] as const] : [];
    }),
  );

  // 선택이 다음 자리로 넘어가면 가로 자리 목록에서 그 자리가 보이게 한다.
  const reducedMotion = usePrefersReducedMotion();
  useEffect(() => {
    seatRefs.current.get(selected)?.scrollIntoView({
      behavior: reducedMotion ? "instant" : "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [selected, reducedMotion]);

  function choose(outfitId: string) {
    if (submitting) return;
    onPick(selected, outfitId);
    const nextPicks = { ...picks, [selected]: outfitId };
    setSelected(nextEmptySeat(nextPicks, selected) ?? selected);
  }

  function fillEmpty() {
    if (submitting) return;
    onFillEmpty();
  }

  function submit() {
    if (!allFilled || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    onStartJudging();
  }

  return (
    <Screen
      top={
        <>
          <ThemeHud round={roundNumber(state)} title={currentTheme(state).title} />
          <div className="mt-2.5 flex items-center gap-2 px-1">
            <div className="pt-track h-2.5 flex-1">
              <span style={{ width: `${(filledCount / PARTICIPANT_COUNT) * 100}%` }} />
            </div>
            <span className="text-xs text-lav-600 tabular-nums">{filledCount}/{PARTICIPANT_COUNT}</span>
          </div>
          <ul className="-mx-3 mt-2 flex snap-x gap-2 overflow-x-auto px-3 pb-1 pt-1.5 [scrollbar-width:none]" aria-label="참가자 자리">
            {state.participants.map((participant) => {
              const outfitId = picks[participant.participantId];
              const outfit = outfitId ? findOutfit(outfitId) : undefined;
              const isSelected = participant.participantId === selected;
              return (
                <li key={participant.participantId} className="w-[4.75rem] shrink-0 snap-center">
                  <button
                    type="button"
                    ref={(element) => {
                      if (element) seatRefs.current.set(participant.participantId, element);
                      else seatRefs.current.delete(participant.participantId);
                    }}
                    onClick={() => setSelected(participant.participantId)}
                    aria-pressed={isSelected}
                    aria-label={`${participant.name} 자리${outfit ? ` (${outfitLabel(outfit)})` : " (비어 있음)"}`}
                    className={`relative flex w-full flex-col items-center rounded-2xl border-[3px] bg-white px-1 pb-1 pt-0.5 transition ${
                      isSelected ? "-translate-y-1 border-lav-500 shadow-[0_4px_0_var(--color-lav-300)]" : "border-white"
                    }`}
                  >
                    <ParticipantAvatar participant={participant} size="sm" className="h-7 w-7 text-sm" />
                    <ParticipantName participant={participant} className="w-full truncate text-center text-[10px]" />
                    {outfit ? (
                      <OutfitImage outfit={outfit} sizes="76px" className="mt-0.5 aspect-[4/3] w-full rounded-lg" />
                    ) : (
                      <div className="mt-0.5 flex aspect-[4/3] w-full items-center justify-center rounded-lg border-2 border-dashed border-lav-200 bg-lav-50 text-[10px] text-lav-300">
                        {isSelected ? "선택 중" : "비어 있음"}
                      </div>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      }
      bottom={
        <>
          <button type="button" onClick={fillEmpty} disabled={allFilled || submitting} className="pt-btn pt-btn-ghost flex-1 px-2 py-3 text-sm">
            🎲 무작위 채우기
          </button>
          <button type="button" onClick={submit} disabled={!allFilled || submitting} className="pt-btn pt-btn-gold flex-[1.3] px-2 py-3 text-lg">
            {submitting ? "요청 중…" : "심사 시작"}
          </button>
        </>
      }
    >
      <h2 className="pt-divider mb-3 mt-1 text-base">
        {selectedParticipant ? (
          <span className="flex items-center gap-1.5">
            <ParticipantName participant={selectedParticipant} /> <span className="text-lav-400">의 코디</span>
          </span>
        ) : (
          "CLOSET"
        )}
      </h2>
      <ul className="grid grid-cols-2 gap-2.5" aria-label="코디 목록">
        {OUTFITS.map((outfit) => {
          const owner = ownerByOutfit.get(outfit.outfitId);
          const isCurrent = owner?.participantId === selected;
          const takenByOther = owner !== undefined && !isCurrent;
          return (
            <li key={outfit.outfitId}>
              <button
                type="button"
                onClick={() => choose(outfit.outfitId)}
                disabled={takenByOther || submitting}
                className={`relative w-full overflow-hidden rounded-3xl border-[3px] bg-white p-1.5 text-left transition active:scale-[0.97] ${
                  isCurrent
                    ? "border-lav-500 shadow-[0_5px_0_var(--color-lav-300)]"
                    : takenByOther
                      ? "cursor-not-allowed border-lav-100 opacity-45 grayscale-[0.7]"
                      : "border-lav-100 shadow-[0_5px_0_var(--color-lav-100)]"
                }`}
              >
                <OutfitImage outfit={outfit} sizes="210px" className="aspect-[4/3] w-full rounded-2xl bg-lav-50" />
                <div className="flex items-center justify-between gap-1 px-1 pb-0.5 pt-1.5">
                  <span className="truncate text-sm text-ink">{outfitLabel(outfit)}</span>
                  {isCurrent && <span className="shrink-0 rounded-full bg-lav-500 px-2 py-0.5 text-[10px] text-white">선택됨</span>}
                  {takenByOther && owner && (
                    <span className="flex min-w-0 shrink items-center gap-1 text-[10px] text-foreground/70">
                      <ParticipantAvatar participant={owner} size="sm" className="h-5 w-5 border-2 text-[10px]" />
                      <span className="truncate">{owner.name}</span>
                    </span>
                  )}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </Screen>
  );
}
