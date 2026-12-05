"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Participant } from "../../../lib/game/types";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { Screen } from "./screen";

const MIN_TOTAL_MS = 2000;
const MAX_TOTAL_MS = 4000;
const SETTLE_MS = 500;

export function MatchingPhase({ participants, onDone }: { participants: Participant[]; onDone: () => void }) {
  // p1(나)은 처음부터 자리에 있다.
  const [filled, setFilled] = useState(1);
  const finish = useEffectEvent(onDone);

  useEffect(() => {
    const opponents = participants.length - 1;
    // "모두 모였어요!"를 보여 주는 시간까지 합쳐 전체 2~4초 안에 끝낸다.
    const total = MIN_TOTAL_MS + Math.random() * (MAX_TOTAL_MS - MIN_TOTAL_MS);
    const step = (total - SETTLE_MS) / opponents;
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let index = 1; index <= opponents; index++) {
      // 간격을 조금씩 흔들되 마지막 상대는 정확히 total - SETTLE_MS에 들어온다.
      const jitter = index === opponents ? 0 : (Math.random() - 0.5) * step * 0.6;
      timers.push(setTimeout(() => setFilled((count) => Math.max(count, index + 1)), step * index + jitter));
    }
    timers.push(setTimeout(finish, total));
    return () => timers.forEach(clearTimeout);
  }, [participants.length]);

  const count = Math.min(filled, participants.length);
  const done = count >= participants.length;

  return (
    <Screen center>
      <section className="text-center">
        <p className="ui-label text-rose">Casting</p>
        <h1 className="mt-2 font-display text-[1.9rem] font-bold">{done ? "모두 모였어요!" : "상대를 찾는 중…"}</h1>
        <div className="mx-auto mt-4 flex max-w-[15rem] items-center gap-3">
          <div className="ui-track ui-track-rose flex-1">
            <span style={{ width: `${(count / participants.length) * 100}%` }} />
          </div>
          <span className="ui-numeral text-sm text-ink-soft">
            {count}/{participants.length}
          </span>
        </div>
      </section>
      <ul className="mt-8 grid grid-cols-4 gap-2">
        {participants.map((participant, index) => {
          const arrived = index < filled;
          return (
            <li key={participant.participantId}>
              <div
                className={`flex aspect-[3/4] flex-col items-center justify-between rounded-2xl px-1 pb-2 pt-1.5 ${
                  arrived ? "ui-card animate-pop-in" : "border border-dashed border-ink/15"
                }`}
              >
                <span className="ui-numeral self-start pl-1 text-[0.7rem] text-ink-soft">No.{index + 1}</span>
                {arrived ? (
                  <ParticipantAvatar participant={participant} size="md" />
                ) : (
                  <span className="flex h-11 w-11 animate-pulse items-center justify-center rounded-full bg-ink/5 font-latin text-lg italic text-ink/25">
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
    </Screen>
  );
}
