"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DAILY_REWARD_LIMIT, loadRemainingRewards, subscribeRewards } from "../../../lib/game/daily-rewards";
import { MATCH_COMPLETE_MS, STAGE_CURTAIN_DROP_MS } from "../../../lib/game/transitions";
import type { Participant } from "../../../lib/game/types";
import { playSfx } from "../../../lib/sound/engine";
import { useMusic, usePreloadSounds } from "./sound";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { Screen } from "./screen";
import { StageCurtain } from "./stage-curtain";

/**
 * 빈자리 7개가 다 채워지기까지 걸리는 시간(2~4초). 그 뒤 "매칭 완료!"를 MATCH_COMPLETE_MS 동안 보여 주고,
 * 위에서 커튼이 내려와 화면을 덮으면 주제 공개로 넘어간다(주제 화면은 닫힌 커튼에서 시작한다).
 */
const MIN_FILL_MS = 2000;
const MAX_FILL_MS = 4000;
const NEXT_MUSIC = ["dressing"] as const;

export function MatchingPhase({ participants, onDone }: { participants: Participant[]; onDone: () => void }) {
  useMusic("lobby");
  usePreloadSounds(NEXT_MUSIC);
  // p1(나)은 처음부터 자리에 있다.
  const [filled, setFilled] = useState(1);
  const [closing, setClosing] = useState(false);
  const finishedRef = useRef(false);
  // 커튼이 다 내려온 뒤(animationend) 한 번만 주제 공개로 넘어간다.
  function finish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onDone();
  }

  useEffect(() => {
    const opponents = participants.length - 1;
    const fillMs = MIN_FILL_MS + Math.random() * (MAX_FILL_MS - MIN_FILL_MS);
    const step = fillMs / opponents;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let index = 1; index <= opponents; index++) {
      // 간격을 조금씩 흔들되 마지막 상대는 정확히 fillMs에 들어온다.
      const jitter = index === opponents ? 0 : (Math.random() - 0.5) * step * 0.6;
      timers.push(setTimeout(() => setFilled((count) => Math.max(count, index + 1)), step * index + jitter));
    }
    return () => timers.forEach(clearTimeout);
  }, [participants.length]);

  // 오늘 남은 일일 보상 횟수(이 게임을 끝까지 마치면 1번 쓴다).
  const rewardsLeft = useSyncExternalStore(subscribeRewards, loadRemainingRewards, () => DAILY_REWARD_LIMIT);
  const count = Math.min(filled, participants.length);
  const done = count >= participants.length;

  // 다 채워지면 "매칭 완료!"를 잠깐 보여 준 뒤 커튼을 내린다(완료 표시가 실제로 나타난 시점부터 잰다).
  useEffect(() => {
    if (!done) return;
    const ready = setTimeout(() => playSfx("matchReady"), 0);
    const timer = setTimeout(() => setClosing(true), MATCH_COMPLETE_MS);
    return () => {
      clearTimeout(ready);
      clearTimeout(timer);
      setClosing(false);
    };
  }, [done]);

  return (
    <Screen center>
      {done && (
        // 매칭 완료 표시: 자리 위에 겹쳐 튀어나온다.
        <div className="pointer-events-none fixed inset-0 z-40 mx-auto flex max-w-[440px] items-center justify-center bg-ink/25 animate-fade-in">
          <div
            role="status"
            className="flex flex-col items-center rounded-[2rem] bg-[linear-gradient(180deg,#c23f59,var(--color-rose-deep))] px-10 pb-6 pt-5 text-cream shadow-[inset_0_-5px_0_rgba(0,0,0,0.18),0_24px_50px_-18px_rgba(140,28,52,0.7)]"
            style={{ animation: "match-complete 620ms cubic-bezier(0.34, 1.4, 0.64, 1) both" }}
          >
            <span className="ui-label text-[0.65rem] text-gold-soft">Match</span>
            <p className="mt-1 font-display text-[2.4rem] leading-none">매칭 완료!</p>
            <p className="mt-2 text-sm text-cream/80">8명이 모두 모였어요</p>
          </div>
        </div>
      )}
      <section className="text-center">
        <p className="ui-label text-rose">Casting</p>
        <h1 className="mt-2 font-display text-[1.9rem]">{done ? "모두 모였어요!" : "상대를 찾는 중…"}</h1>
        <div className="mx-auto mt-4 flex max-w-[15rem] items-center gap-3">
          <div className="ui-track ui-track-rose flex-1">
            <span style={{ width: `${(count / participants.length) * 100}%` }} />
          </div>
          <span className="ui-numeral text-sm text-ink-soft">
            {count}/{participants.length}
          </span>
        </div>
        <p
          className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full bg-gold-soft/45 px-3 py-1 text-xs text-ink-soft"
          aria-label={`오늘 남은 일일 보상 ${rewardsLeft}회, 하루 ${DAILY_REWARD_LIMIT}회`}
        >
          <svg viewBox="0 0 24 24" className="size-3.5 text-rose" fill="currentColor" aria-hidden>
            <path d="M4 11h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9Zm-1-4h18v3H3V7Zm8 0h2v14h-2V7Zm1-1.2C10.6 3.6 8.2 2.6 7.1 3.7c-1 1 .1 3 4.9 3.3Zm0 0c1.4-2.2 3.8-3.2 4.9-2.1 1 1-.1 3-4.9 3.3Z" />
          </svg>
          <span>일일 보상</span>
          <span className="ui-numeral font-semibold text-ink">
            {rewardsLeft}/{DAILY_REWARD_LIMIT}
          </span>
        </p>
      </section>
      <ul className="mt-8 grid grid-cols-4 gap-2">
        {participants.map((participant, index) => {
          const arrived = index < filled;
          return (
            <li key={participant.participantId}>
              <div
                className={`flex aspect-[3/4] flex-col items-center justify-between rounded-2xl px-1 pb-2 pt-1.5 ${
                  arrived ? "ui-card animate-pop-in" : "bg-ink/[0.04]"
                }`}
              >
                <span className="ui-numeral self-start pl-1 text-[0.7rem] text-ink-soft">No.{index + 1}</span>
                {arrived ? (
                  <ParticipantAvatar participant={participant} size="md" />
                ) : (
                  <span className="ui-tile flex h-11 w-11 animate-pulse items-center justify-center bg-ink/[0.06] font-display text-lg text-ink/25">
                    ?
                  </span>
                )}
                <span className="h-4 w-full truncate text-center text-[0.7rem]">
                  {arrived ? <ParticipantName participant={participant} /> : <span className="text-ink/30">대기 중</span>}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {closing && <StageCurtain mode="drop" sound="curtainClose" durationMs={STAGE_CURTAIN_DROP_MS} onDone={finish} />}
    </Screen>
  );
}
