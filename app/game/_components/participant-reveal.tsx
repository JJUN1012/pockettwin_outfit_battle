"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import type { Outfit } from "../../../data/outfits";
import { AUTO_ADVANCE_MS, CAMERA_PAN_MS, drawRevealDelays, RUNWAY_SCENE_MS } from "../../../lib/game/reveal";
import type { Participant } from "../../../lib/game/types";
import type { Ranking } from "../../../lib/judge/api-types";
import { JUDGE_IDS, JUDGE_LABELS, type JudgeId } from "../../../lib/judge/judges";
import { JuryScene } from "./jury-scene";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { RunwayScene } from "./runway-scene";
import { Screen } from "./screen";
import { useCountUp, usePrefersReducedMotion } from "./use-count-up";

/** runway: 커튼이 열리고 모델 워킹 → pan: 화면이 왼쪽으로 이동 → jury: 심사위원이 팻말을 든다 */
type Stage = "runway" | "pan" | "jury";

export function ParticipantReveal({
  hud,
  participant,
  lookNumber,
  outfit,
  ranking,
  startTotal,
  introDelayMs = 0,
  onDone,
}: {
  hud: ReactNode;
  participant: Participant;
  lookNumber: number;
  outfit: Outfit;
  ranking: Ranking;
  startTotal: number;
  /** 첫 참가자 앞에서 화면 전체 커튼이 걷히는 시간. 그동안 런웨이 장면은 시작하지 않는다. */
  introDelayMs?: number;
  onDone: () => void;
}) {
  const [stage, setStage] = useState<Stage>("runway");
  /** 첫 참가자 앞에서 화면 전체 커튼이 다 걷혔는지. 걷히기 전에는 가려진 건너뛰기 버튼을 두지 않는다. */
  const [curtainOpen, setCurtainOpen] = useState(introDelayMs === 0);
  // 공개된 순서대로 쌓는다(화면 낭독기 안내에도 쓴다).
  const [revealed, setRevealed] = useState<readonly JudgeId[]>([]);
  const advancedRef = useRef(false);
  const reducedMotion = usePrefersReducedMotion();

  const revealedSet = new Set(revealed);
  const target = startTotal + ranking.reviews
    .filter(({ judgeId }) => revealedSet.has(judgeId))
    .reduce((sum, { score }) => sum + score, 0);
  const display = useCountUp(target);
  const done = revealed.length === JUDGE_IDS.length && display === target;
  const lastJudge = revealed[revealed.length - 1];
  const lastReview = ranking.reviews.find(({ judgeId }) => judgeId === lastJudge);

  // 연출이 끝나면 버튼 없이 자동으로 다음 참가자로 넘어간다(한 번만).
  const autoAdvance = useEffectEvent(() => {
    if (advancedRef.current) return;
    advancedRef.current = true;
    onDone();
  });
  const checkFinalTotal = useEffectEvent(() => {
    if (process.env.NODE_ENV !== "production" && display !== startTotal + ranking.total) {
      console.error(`Reveal total mismatch for ${participant.participantId}: ${display} !== ${startTotal + ranking.total}`);
    }
  });

  // 0) 화면 전체 커튼이 걷힌 뒤에 워킹 건너뛰기 버튼을 보여 준다.
  useEffect(() => {
    if (introDelayMs === 0) return;
    const timer = setTimeout(() => setCurtainOpen(true), introDelayMs);
    return () => {
      clearTimeout(timer);
      setCurtainOpen(false);
    };
  }, [introDelayMs]);

  // 1) 런웨이(워킹 → 정지)가 끝나면 심사석으로 화면을 옮긴다.
  useEffect(() => {
    if (stage !== "runway") return;
    const timer = setTimeout(() => setStage("pan"), introDelayMs + RUNWAY_SCENE_MS);
    return () => clearTimeout(timer);
  }, [stage, introDelayMs]);

  // 2) 화면 이동이 끝나면 심사석 단계로 간다(동작 줄이기에서는 바로).
  useEffect(() => {
    if (stage !== "pan") return;
    const timer = setTimeout(() => setStage("jury"), reducedMotion ? 0 : CAMERA_PAN_MS);
    return () => clearTimeout(timer);
  }, [stage, reducedMotion]);

  // 3) 심사석이 화면에 들어온 시점부터 심사위원마다 0.5~3초 사이 무작위 시점에 팻말을 든다.
  useEffect(() => {
    if (stage !== "jury") return;
    const delays = drawRevealDelays();
    const timers = JUDGE_IDS.map((judgeId) => setTimeout(() => {
      setRevealed((previous) => (previous.includes(judgeId) ? previous : [...previous, judgeId]));
    }, delays[judgeId]));
    return () => timers.forEach(clearTimeout);
  }, [stage]);

  useEffect(() => {
    if (!done) return;
    checkFinalTotal();
    const timer = setTimeout(autoAdvance, AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [done]);

  const look = String(lookNumber).padStart(2, "0");

  return (
    // 위쪽 장식 천(curtain): 첫 참가자 앞에서 올라간 커튼의 아랫단이 이 자리에 고정된다.
    <Screen tone="dark" curtain top={hud}>
      {/* 쇼 화면: 런웨이와 심사석을 나란히 두고, 워킹이 끝나면 왼쪽으로 밀어 심사석을 비춘다.
          높이 하한은 폭에 비례시켜, 짧은 창에서도 런웨이 그림(세로로 긴 비율)의 원형 단이 잘리지 않게 한다(대신 화면이 스크롤된다). */}
      <div className="relative h-[min(132vw,calc(100dvh-15.5rem),600px)] min-h-[min(112vw,30rem)] overflow-hidden rounded-[1.75rem] bg-night shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]">
        <div className="show-track" style={{ transform: stage === "runway" ? "translateX(0)" : "translateX(-50%)" }}>
          <div aria-hidden={stage !== "runway"}>
            <RunwayScene outfit={outfit} lookNumber={lookNumber} delayMs={introDelayMs} />
          </div>
          <div aria-hidden={stage === "runway"}>
            <JuryScene reviews={ranking.reviews} revealed={revealedSet} />
          </div>
        </div>
        {stage === "runway" && curtainOpen && (
          <button
            type="button"
            onClick={() => setStage("pan")}
            className="ui-chip ui-chip-dark absolute bottom-3 right-3 z-10 text-xs backdrop-blur"
          >
            워킹 건너뛰기 <span aria-hidden>›</span>
          </button>
        )}
      </div>

      {/* 참가자와 누적 총점 */}
      <div className="mt-3 flex items-center gap-3 rounded-[1.5rem] bg-white/[0.07] px-3 py-2.5">
        <ParticipantAvatar participant={participant} size="md" />
        <div className="min-w-0 flex-1">
          <p className="ui-label text-[0.6rem] text-gold">Look {look}</p>
          <ParticipantName participant={participant} className="block truncate font-display text-xl" />
        </div>
        <div className="text-right">
          <p className="ui-label text-[0.6rem] text-cream/50">Total</p>
          <p className="ui-numeral text-[2.4rem] leading-none text-cream" aria-live="off">
            {display}
          </p>
        </div>
      </div>

      {/* 화면 낭독기: 팻말이 오를 때마다 점수를, 끝나면 누적 총점을 알린다. */}
      <p className="sr-only" aria-live="polite">
        {done
          ? `${participant.name} 누적 총점 ${display}점`
          : lastJudge && lastReview
            ? `${JUDGE_LABELS[lastJudge]} ${lastReview.score}점`
            : stage === "runway"
              ? `${participant.name} 런웨이 워킹 중`
              : `${participant.name} 심사 중`}
      </p>
    </Screen>
  );
}
