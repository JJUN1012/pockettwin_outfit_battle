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
          <div className="mt-3 flex items-center gap-2.5">
            <span className="ui-label text-ink-soft">Line-up</span>
            <div className="ui-track ui-track-rose flex-1">
              <span style={{ width: `${(filledCount / PARTICIPANT_COUNT) * 100}%` }} />
            </div>
            <span className="ui-numeral text-sm text-ink-soft">{filledCount}/{PARTICIPANT_COUNT}</span>
          </div>
          <ul className="-mx-4 mt-2 flex snap-x gap-2 overflow-x-auto px-4 pb-2 pt-1.5 [scrollbar-width:none]" aria-label="참가자 자리">
            {state.participants.map((participant, index) => {
              const outfitId = picks[participant.participantId];
              const outfit = outfitId ? findOutfit(outfitId) : undefined;
              const isSelected = participant.participantId === selected;
              return (
                <li key={participant.participantId} className="w-[4.6rem] shrink-0 snap-center">
                  <button
                    type="button"
                    ref={(element) => {
                      if (element) seatRefs.current.set(participant.participantId, element);
                      else seatRefs.current.delete(participant.participantId);
                    }}
                    onClick={() => setSelected(participant.participantId)}
                    aria-pressed={isSelected}
                    aria-label={`${participant.name} 자리${outfit ? ` (${outfitLabel(outfit)})` : " (비어 있음)"}`}
                    className={`relative flex w-full flex-col items-center rounded-2xl bg-paper px-1 pb-1.5 pt-1 transition ${
                      isSelected
                        ? "-translate-y-0.5 shadow-[0_0_0_1.5px_var(--color-ink),0_10px_20px_-10px_rgba(42,36,64,0.6)]"
                        : "shadow-[0_0_0_1px_var(--color-line)]"
                    }`}
                  >
                    <span className="ui-numeral absolute left-1.5 top-1 text-[0.6rem] text-ink-soft">{index + 1}</span>
                    <ParticipantAvatar participant={participant} size="sm" className="h-7 w-7 text-sm" />
                    <ParticipantName participant={participant} className="mt-0.5 w-full truncate text-center text-[0.65rem]" />
                    {outfit ? (
                      <OutfitImage outfit={outfit} sizes="74px" className="mt-1 aspect-[4/3] w-full rounded-lg bg-cream" />
                    ) : (
                      <div
                        className={`mt-1 flex aspect-[4/3] w-full items-center justify-center rounded-lg border border-dashed text-[0.6rem] ${
                          isSelected ? "border-rose/60 bg-rose-soft/60 text-rose" : "border-ink/15 text-ink/35"
                        }`}
                      >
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
          <button type="button" onClick={fillEmpty} disabled={allFilled || submitting} className="ui-btn ui-btn-line flex-1 px-3 text-sm">
            빈자리 무작위 채우기
          </button>
          <button type="button" onClick={submit} disabled={!allFilled || submitting} className="ui-btn ui-btn-accent flex-[1.1] px-3 text-base">
            {submitting ? "요청 중…" : "심사 시작"}
          </button>
        </>
      }
    >
      <h2 className="ui-rule mb-3 mt-1 text-sm text-ink-soft">
        {selectedParticipant ? (
          <span className="flex items-baseline gap-1.5">
            <span className="ui-label text-ink-soft">Closet</span>
            <ParticipantName participant={selectedParticipant} className="font-display font-bold text-ink" />
            <span>의 코디</span>
          </span>
        ) : (
          <span className="ui-label">Closet</span>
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
                className={`relative w-full overflow-hidden rounded-[1.25rem] bg-paper p-1.5 text-left transition active:scale-[0.98] ${
                  isCurrent
                    ? "shadow-[0_0_0_1.5px_var(--color-ink),0_14px_26px_-14px_rgba(42,36,64,0.6)]"
                    : takenByOther
                      ? "cursor-not-allowed opacity-40 shadow-[0_0_0_1px_var(--color-line)]"
                      : "shadow-[0_0_0_1px_var(--color-line),0_10px_24px_-18px_rgba(42,36,64,0.5)]"
                }`}
              >
                <OutfitImage
                  outfit={outfit}
                  sizes="200px"
                  className="aspect-[4/3] w-full rounded-[0.95rem] bg-[radial-gradient(80%_70%_at_50%_100%,#efe6da,#f8f3ec)]"
                />
                <div className="flex items-center justify-between gap-1 px-1 pb-0.5 pt-1.5">
                  <span className="truncate text-sm">{outfitLabel(outfit)}</span>
                  {isCurrent && <span className="ui-label shrink-0 rounded-full bg-ink px-2 py-0.5 text-[0.55rem] text-cream">Pick</span>}
                  {takenByOther && owner && (
                    <span className="flex min-w-0 shrink items-center gap-1 text-[0.65rem] text-ink-soft">
                      <ParticipantAvatar participant={owner} size="sm" className="h-5 w-5 text-[0.65rem]" />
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
