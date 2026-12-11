"use client";

import { useEffect, useRef, useState } from "react";
import { findOutfit, outfitLabel, OUTFITS } from "../../../data/outfits";
import { currentRound, currentTheme, nextEmptySeat, roundNumber } from "../../../lib/game/flow";
import { SCREEN_SLIDE_IN_MS, STAGE_CURTAIN_DROP_MS } from "../../../lib/game/transitions";
import { PARTICIPANT_COUNT, type GameState, type ParticipantId } from "../../../lib/game/types";
import { playSfx, setMusic } from "../../../lib/sound/engine";
import { OutfitImage } from "./outfit-image";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { ThemeHud } from "./round-badge";
import { Screen } from "./screen";
import { useMusic, usePreloadSounds } from "./sound";
import { StageCurtain } from "./stage-curtain";
import { usePrefersReducedMotion } from "./use-count-up";

const NEXT_MUSIC = ["backstage", "show"] as const;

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
  useMusic("dressing");
  usePreloadSounds(NEXT_MUSIC);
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

  // 심사 시작: 커튼이 다 내려와 닫힌 뒤(animationend) 한 번만 심사를 요청한다(동작 줄이기에서는 바로).
  const requestedRef = useRef(false);
  function startJudging() {
    if (requestedRef.current) return;
    requestedRef.current = true;
    onStartJudging();
  }
  // 커튼이 닫히기 전에 화면이 숨겨지면(뒤로 가기 등) 보류 중인 제출을 풀어, 돌아왔을 때 저절로 심사가 요청되지 않게 한다.
  // 고른 코디는 저장돼 있으므로 심사 시작 버튼을 다시 누르면 된다.
  useEffect(() => {
    if (!submitting) return;
    return () => {
      if (requestedRef.current) return;
      submittedRef.current = false;
      setSubmitting(false);
      setMusic("dressing");
    };
  }, [submitting]);

  function choose(outfitId: string, takenByOther: boolean) {
    if (submitting) return;
    if (takenByOther) {
      playSfx("unavailable");
      return;
    }
    playSfx("equip");
    onPick(selected, outfitId);
    const nextPicks = { ...picks, [selected]: outfitId };
    setSelected(nextEmptySeat(nextPicks, selected) ?? selected);
  }

  function fillEmpty() {
    if (submitting || allFilled) return;
    playSfx("shuffle");
    onFillEmpty();
  }

  function submit() {
    if (!allFilled || submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setMusic("backstage");
  }

  return (
    <>
      <Screen
        // 주제 화면이 오른쪽으로 밀려 나간 자리에 왼쪽에서 들어온다. 끝난 뒤 transform을 남기지 않는다(backwards).
        frameStyle={{ animation: `screen-slide-in-left ${SCREEN_SLIDE_IN_MS}ms cubic-bezier(0.22, 1, 0.36, 1) backwards` }}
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
                      onClick={() => {
                        playSfx("seatTap");
                        setSelected(participant.participantId);
                      }}
                      aria-pressed={isSelected}
                      aria-label={`${participant.name} 자리${outfit ? ` (${outfitLabel(outfit)})` : " (비어 있음)"}`}
                      className={`relative flex w-full flex-col items-center rounded-[1.1rem] px-1 pb-1.5 pt-1 transition ${
                        isSelected
                          ? "-translate-y-0.5 bg-rose-soft shadow-[0_12px_22px_-12px_rgba(183,54,81,0.65)]"
                          : "bg-paper shadow-[0_8px_18px_-14px_rgba(42,36,64,0.45)]"
                      }`}
                    >
                      <span className="ui-numeral absolute left-2 top-1 text-[0.6rem] text-ink-soft">{index + 1}</span>
                      <ParticipantAvatar participant={participant} size="sm" className="h-7 w-7 text-sm" />
                      <ParticipantName participant={participant} className="mt-0.5 w-full truncate text-center text-[0.65rem]" />
                      {outfit ? (
                        <OutfitImage outfit={outfit} sizes="74px" className="mt-1 aspect-[4/3] w-full rounded-lg bg-cream" />
                      ) : (
                        <div
                          className={`mt-1 flex aspect-[4/3] w-full items-center justify-center rounded-lg text-[0.6rem] ${
                            isSelected ? "bg-paper/80 text-rose-deep" : "bg-ink/[0.05] text-ink/40"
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
              <ParticipantName participant={selectedParticipant} className="font-display text-base text-ink" />
              <span>의 코디</span>
            </span>
          ) : (
            <span className="ui-label">Closet</span>
          )}
        </h2>
        <ul className="grid grid-cols-4 gap-1.5" aria-label="코디 목록">
          {OUTFITS.map((outfit) => {
            const owner = ownerByOutfit.get(outfit.outfitId);
            const isCurrent = owner?.participantId === selected;
            const takenByOther = owner !== undefined && !isCurrent;
            return (
              <li key={outfit.outfitId}>
                <button
                  type="button"
                  onClick={() => choose(outfit.outfitId, takenByOther)}
                  disabled={submitting}
                  aria-disabled={takenByOther || undefined}
                  className={`relative w-full overflow-hidden rounded-[0.7rem] p-[3px] text-left transition ${
                    isCurrent
                      ? "bg-rose-soft shadow-[0_7px_13px_-7px_rgba(183,54,81,0.6)]"
                      : takenByOther
                        ? "cursor-not-allowed bg-paper opacity-40"
                        : "bg-paper shadow-[0_5px_12px_-9px_rgba(42,36,64,0.5)]"
                  } ${takenByOther ? "" : "enabled:active:scale-[0.98]"}`}
                >
                  <OutfitImage
                    outfit={outfit}
                    sizes="100px"
                    className="aspect-[4/3] w-full rounded-[0.5rem] bg-[radial-gradient(80%_70%_at_50%_100%,#efe6da,#f8f3ec)]"
                  />
                  <div className="flex items-center justify-between gap-0.5 px-0.5 pb-0 pt-0.5">
                    <span className="truncate text-[0.6rem] leading-tight">{outfitLabel(outfit)}</span>
                    {isCurrent && <span className="ui-label shrink-0 rounded-full bg-rose-deep px-1 py-0 text-[0.45rem] leading-tight text-cream">Pick</span>}
                    {takenByOther && owner && (
                      <span className="flex min-w-0 shrink items-center gap-0.5 text-[0.5rem] leading-tight text-ink-soft">
                        <ParticipantAvatar participant={owner} size="xs" />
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
      {/* 슬라이드 중인 화면 틀(transform) 바깥에 두어 커튼이 항상 화면(뷰포트) 기준으로 덮게 한다. */}
      {submitting && <StageCurtain mode="drop" sound="curtainClose" durationMs={STAGE_CURTAIN_DROP_MS} onDone={startJudging} />}
    </>
  );
}
