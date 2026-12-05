"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import type { Outfit } from "../../../data/outfits";
import { AUTO_ADVANCE_MS, drawRevealDelays } from "../../../lib/game/reveal";
import type { Participant } from "../../../lib/game/types";
import type { Ranking } from "../../../lib/judge/api-types";
import { JUDGE_IDS, JUDGE_LABELS, type JudgeId } from "../../../lib/judge/judges";
import { JudgeTable } from "./judge-table";
import { OutfitImage } from "./outfit-image";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { Screen } from "./screen";
import { useCountUp } from "./use-count-up";

export function ParticipantReveal({
  hud,
  participant,
  outfit,
  ranking,
  startTotal,
  onDone,
}: {
  hud: ReactNode;
  participant: Participant;
  outfit: Outfit;
  ranking: Ranking;
  startTotal: number;
  onDone: () => void;
}) {
  // 공개된 순서대로 쌓는다(화면 낭독기 안내에도 쓴다).
  const [revealed, setRevealed] = useState<readonly JudgeId[]>([]);
  const advancedRef = useRef(false);

  const revealedSet = new Set(revealed);
  const target = startTotal + ranking.reviews
    .filter(({ judgeId }) => revealedSet.has(judgeId))
    .reduce((sum, { score }) => sum + score, 0);
  const display = useCountUp(target);
  const done = revealed.length === JUDGE_IDS.length && display === target;
  const lastJudge = revealed[revealed.length - 1];
  const lastReview = ranking.reviews.find(({ judgeId }) => judgeId === lastJudge);

  function advance() {
    if (advancedRef.current) return;
    advancedRef.current = true;
    onDone();
  }
  const autoAdvance = useEffectEvent(advance);
  const checkFinalTotal = useEffectEvent(() => {
    if (process.env.NODE_ENV !== "production" && display !== startTotal + ranking.total) {
      console.error(`Reveal total mismatch for ${participant.participantId}: ${display} !== ${startTotal + ranking.total}`);
    }
  });

  // 심사위원마다 0.5~3초 사이 무작위 시점에 팻말을 든다.
  useEffect(() => {
    const delays = drawRevealDelays();
    const timers = JUDGE_IDS.map((judgeId) => setTimeout(() => {
      setRevealed((previous) => (previous.includes(judgeId) ? previous : [...previous, judgeId]));
    }, delays[judgeId]));
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (!done) return;
    checkFinalTotal();
    const timer = setTimeout(autoAdvance, AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [done]);

  return (
    <Screen
      top={hud}
      bottom={
        <button type="button" onClick={advance} disabled={!done} className="pt-btn w-full py-3.5 text-xl">
          다음
        </button>
      }
    >
      <div className="flex animate-rise-in items-center gap-2.5">
        <ParticipantAvatar participant={participant} size="lg" className="h-14 w-14 text-3xl" />
        <ParticipantName participant={participant} className="min-w-0 flex-1 truncate text-2xl" />
        <div className="pt-card-gold relative w-[8.5rem] shrink-0 px-3 pb-1.5 pt-3.5 text-center">
          <span className="pt-ribbon pt-ribbon-gold absolute left-2.5 top-0 -translate-y-1/2 text-[11px]">누적 총점</span>
          <div className="text-[2.6rem] leading-none text-ink tabular-nums" aria-live="off">
            {display}
          </div>
        </div>
      </div>

      <div className="pt-card mt-3 p-1.5">
        {/* 심사석까지 한 화면에 들어가도록 사진 상자를 조금 낮게 둔다(사진은 잘리지 않고 contain). */}
        <OutfitImage outfit={outfit} sizes="420px" priority className="aspect-[16/10] w-full rounded-[1.25rem] bg-lav-50" />
      </div>

      <div className="mt-3">
        <JudgeTable reviews={ranking.reviews} revealed={revealedSet} />
      </div>

      {/* 화면 낭독기: 팻말이 오를 때마다 점수를, 끝나면 누적 총점을 알린다. */}
      <p className="sr-only" aria-live="polite">
        {done
          ? `${participant.name} 누적 총점 ${display}점`
          : lastJudge && lastReview
            ? `${JUDGE_LABELS[lastJudge]} ${lastReview.score}점`
            : `${participant.name} 심사 중`}
      </p>
    </Screen>
  );
}
