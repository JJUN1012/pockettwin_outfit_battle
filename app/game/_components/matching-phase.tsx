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
      <section className="pt-card px-3 pb-5 pt-6 text-center">
        <h1 className="text-3xl text-lav-600">{done ? "모두 모였어요!" : "상대를 찾는 중…"}</h1>
        <div className="mx-auto mt-4 flex items-center gap-3 px-2">
          <div className="pt-track flex-1">
            <span style={{ width: `${(count / participants.length) * 100}%` }} />
          </div>
          <span className="text-sm text-lav-500 tabular-nums">{count}/{participants.length}</span>
        </div>
        <ul className="mt-5 grid grid-cols-4 gap-2.5">
          {participants.map((participant, index) => (
            <li key={participant.participantId} className="flex flex-col items-center">
              <div className="pt-tile flex aspect-square w-full items-center justify-center">
                {index < filled ? (
                  <ParticipantAvatar participant={participant} size="lg" className="h-14 w-14 animate-pop-in text-3xl" />
                ) : (
                  <span className="flex h-14 w-14 animate-pulse items-center justify-center rounded-full bg-white/70 text-2xl text-lav-300">
                    ?
                  </span>
                )}
              </div>
              <span className="mt-1.5 h-5 w-full truncate text-xs">
                {index < filled ? <ParticipantName participant={participant} /> : <span className="text-lav-300">대기 중</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </Screen>
  );
}
