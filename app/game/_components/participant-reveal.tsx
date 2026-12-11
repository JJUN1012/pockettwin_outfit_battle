"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type ReactNode, type TransitionEvent } from "react";
import type { Outfit } from "../../../data/outfits";
import { AUDIENCE_PERIOD, SUEDE_NAP_TILE, seamPhase, valanceSeamPhase } from "../../../lib/game/drapes";
import { AUTO_ADVANCE_MS, CAMERA_PAN_MS, drawRevealDelays, RETURN_PAN_FALLBACK_MARGIN_MS, RUNWAY_SCENE_MS } from "../../../lib/game/reveal";
import type { Participant } from "../../../lib/game/types";
import type { Ranking } from "../../../lib/judge/api-types";
import { JUDGE_IDS, JUDGE_LABELS, type JudgeId } from "../../../lib/judge/judges";
import { RAISE_SCORE_VISIBLE_MS } from "../../../lib/judge-rig/data";
import { playSfx } from "../../../lib/sound/engine";
import { SCORE_DING_OFFSET_MS, scoreSoundId } from "../../../lib/sound/manifest";
import { ScoreEmotePanel } from "./emote-reactions/score-emote-panel";
import { JuryScene } from "./jury-scene";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import { RoundScoreBadge } from "./round-score-badge";
import { RunwayForeground, RunwayScene } from "./runway-scene";
import { Screen } from "./screen";
import { ShowValance } from "./show-drapes";
import { useCountUp, usePrefersReducedMotion } from "./use-count-up";

/** 모델 워킹 → 심사석으로 이동 → 팻말 공개 → 빈 런웨이로 이동 */
type Stage = "runway" | "pan" | "jury" | "return";

export function ParticipantReveal({
  hud,
  lineup,
  participant,
  lookNumber,
  outfit,
  ranking,
  startTotal,
  introDelayMs = 0,
  holdJuryRigs = false,
  returnToRunway,
  onShowFrame,
  onScoreShown,
  onScoresDone,
  onDone,
}: {
  hud: ReactNode;
  lineup: ReactNode;
  participant: Participant;
  lookNumber: number;
  outfit: Outfit;
  ranking: Ranking;
  startTotal: number;
  /** 첫 참가자 앞에서 화면 전체 커튼이 걷히는 시간. 그동안 런웨이 장면은 시작하지 않는다. */
  introDelayMs?: number;
  /** 무대 커튼이 아직 올라가는 중이면 true. 그동안 심사위원 리그(무거운 텍스처 올리기)를 만들지 않는다. */
  holdJuryRigs?: boolean;
  returnToRunway: boolean;
  /** 쇼 화면 틀(런웨이·심사석을 담는 상자)이 생기고 없어질 때. 공유 채팅 층을 이 틀 위에 맞춰 겹친다. */
  onShowFrame?: (frame: HTMLDivElement | null) => void;
  /** 팻말 점수가 보이게 됐을 때(카운터에 더하는 시점). 연출 전용 반응(채팅)에 쓴다. */
  onScoreShown?: (judgeId: JudgeId, score: number) => void;
  /** 5명이 모두 공개되고 카운터가 멈췄을 때. */
  onScoresDone?: (total: number) => void;
  onDone: () => void;
}) {
  const [stage, setStage] = useState<Stage>("runway");
  /** 첫 참가자 앞에서 화면 전체 커튼이 다 걷혔는지. 걷히기 전에는 가려진 건너뛰기 버튼을 두지 않는다. */
  const [curtainOpen, setCurtainOpen] = useState(introDelayMs === 0);
  // 팻말을 들기 시작한 심사위원(심사석 그림에 전달한다).
  const [raised, setRaised] = useState<readonly JudgeId[]>([]);
  // 팻말의 점수가 보이게 된 순서대로 쌓는다. 카운터와 화면 낭독기 안내는 이 목록만 따른다.
  const [revealed, setRevealed] = useState<readonly JudgeId[]>([]);
  const [juryCurtainPhase, setJuryCurtainPhase] = useState(0);
  const [juryNapPhase, setJuryNapPhase] = useState(0);
  const [audiencePhase, setAudiencePhase] = useState(0);
  const showFrameRef = useRef<HTMLDivElement>(null);
  const advancedRef = useRef(false);
  const reducedMotion = usePrefersReducedMotion();
  const reportShowFrame = useEffectEvent((frame: HTMLDivElement | null) => onShowFrame?.(frame));
  useLayoutEffect(() => {
    reportShowFrame(showFrameRef.current);
    return () => reportShowFrame(null);
  }, []);
  const runwayVisible = stage === "runway" || stage === "return";

  const raisedSet = new Set(raised);
  const revealedSet = new Set(revealed);
  const roundTarget = ranking.reviews
    .filter(({ judgeId }) => revealedSet.has(judgeId))
    .reduce((sum, { score }) => sum + score, 0);
  const target = startTotal + roundTarget;
  const display = useCountUp(target);
  const roundDisplay = useCountUp(roundTarget);
  const done = revealed.length === JUDGE_IDS.length && display === target && roundDisplay === roundTarget;
  const lastJudge = revealed[revealed.length - 1];
  const lastReview = ranking.reviews.find(({ judgeId }) => judgeId === lastJudge);

  const raiseJudge = useEffectEvent((judgeId: JudgeId) => {
    setRaised((previous) => (previous.includes(judgeId) ? previous : [...previous, judgeId]));
  });
  // 점수가 적힌 마지막 그림이 보일 때까지 걸리는 시간(동작 줄이기에서는 팻말을 바로 드므로 0).
  const scoreVisibleDelay = useEffectEvent(() => (reducedMotion ? 0 : RAISE_SCORE_VISIBLE_MS));

  const revealJudge = useEffectEvent((judgeId: JudgeId, timers: ReturnType<typeof setTimeout>[]) => {
    if (revealed.includes(judgeId)) return;
    setRevealed((previous) => (previous.includes(judgeId) ? previous : [...previous, judgeId]));

    const review = ranking.reviews.find((item) => item.judgeId === judgeId);
    if (!review) return;
    onScoreShown?.(judgeId, review.score);
    if (!reducedMotion) playSfx("counter");
    timers.push(setTimeout(() => playSfx(scoreSoundId(review.score)), SCORE_DING_OFFSET_MS));
  });

  // 연출이 끝나면 버튼 없이 자동으로 다음 참가자로 넘어간다(한 번만).
  function finish() {
    if (advancedRef.current) return;
    advancedRef.current = true;
    onDone();
  }

  const finishAfterReturn = useEffectEvent(finish);
  const advanceAfterHold = useEffectEvent(() => {
    if (returnToRunway) setStage("return");
    else finish();
  });
  const reportScoresDone = useEffectEvent(() => onScoresDone?.(ranking.total));
  const checkFinalTotal = useEffectEvent(() => {
    if (process.env.NODE_ENV === "production") return;
    if (display !== startTotal + ranking.total) {
      console.error(`Reveal total mismatch for ${participant.participantId}: ${display} !== ${startTotal + ranking.total}`);
    }
    if (roundDisplay !== ranking.total) {
      console.error(`Reveal round score mismatch for ${participant.participantId}: ${roundDisplay} !== ${ranking.total}`);
    }
  });

  useEffect(() => {
    const frame = showFrameRef.current;
    if (!frame) return;

    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width > 0 && height > 0) {
        setJuryCurtainPhase(valanceSeamPhase(width, height));
        setJuryNapPhase(seamPhase(width, height, SUEDE_NAP_TILE));
        setAudiencePhase(seamPhase(width, height, AUDIENCE_PERIOD));
      }
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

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

  // 3) 심사석이 화면에 들어온 시점부터 심사위원마다 0.5~3초 사이 무작위 시점에 팻말을 들고,
  //    점수가 적힌 마지막 그림이 보이면 카운터에 더한다.
  useEffect(() => {
    if (stage !== "jury") return;
    const delays = drawRevealDelays();
    const scoreDelay = scoreVisibleDelay();
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const judgeId of JUDGE_IDS) {
      timers.push(setTimeout(() => raiseJudge(judgeId), delays[judgeId]));
      timers.push(setTimeout(() => revealJudge(judgeId, timers), delays[judgeId] + scoreDelay));
    }
    return () => timers.forEach(clearTimeout);
  }, [stage]);

  useEffect(() => {
    if (stage !== "jury" || !done) return;
    checkFinalTotal();
    reportScoresDone();
    const timer = setTimeout(advanceAfterHold, AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [stage, done]);

  // 4) 빈 런웨이로 이동을 마치면 다음 참가자를 시작한다.
  useEffect(() => {
    if (stage !== "return") return;
    const delay = returnToRunway ? CAMERA_PAN_MS + RETURN_PAN_FALLBACK_MARGIN_MS : 0;
    const timer = setTimeout(finishAfterReturn, delay);
    return () => clearTimeout(timer);
  }, [stage, returnToRunway]);

  function handleTransitionEnd(event: TransitionEvent<HTMLDivElement>) {
    if (stage === "return" && event.target === event.currentTarget && event.propertyName === "transform") {
      finish();
    }
  }

  const look = String(lookNumber).padStart(2, "0");
  const trackTransform = runwayVisible ? "translateX(0)" : "translateX(-50%)";
  const showModel = stage !== "return";

  return (
    // 위쪽 장식 천(curtain): 첫 참가자 앞에서 올라간 커튼의 아랫단이 이 자리에 고정된다.
    <Screen tone="dark" curtain top={hud} topWide={lineup}>
      {/* 쇼 화면: 런웨이와 심사석을 나란히 두고, 워킹이 끝나면 왼쪽으로 밀어 심사석을 비춘다.
          높이 하한은 폭에 비례시켜, 짧은 창에서도 런웨이 그림(세로로 긴 비율)의 원형 단이 잘리지 않게 한다(대신 화면이 스크롤된다). */}
      <div ref={showFrameRef} className="relative h-[min(132vw,calc(100dvh-16.5rem),600px)] min-h-[min(112vw,30rem)] overflow-hidden rounded-[1.75rem] bg-night shadow-[0_30px_60px_-30px_rgba(0,0,0,0.9)]">
        <div
          className="show-track"
          style={{ transform: trackTransform }}
          onTransitionEnd={handleTransitionEnd}
        >
          <div className="relative" aria-hidden={!runwayVisible}>
            <RunwayScene outfit={outfit} lookNumber={lookNumber} delayMs={introDelayMs} showModel={showModel} />
            <ShowValance />
            <div className="pointer-events-none absolute inset-0">
              <RunwayForeground lookNumber={lookNumber} delayMs={introDelayMs} showModel={showModel} />
            </div>
          </div>
          <div className="relative" aria-hidden={runwayVisible}>
            {/* 첫 참가자는 무대 커튼이 올라가는 동안 심사위원 리그를 만들지 않는다(텍스처 올리기가 메인 스레드를 막아 커튼 천이 끊겨 보인다).
                심사석은 첫 워킹이 끝난 뒤에야 보이므로 늦게 만들어도 된다. */}
            <JuryScene
              reviews={ranking.reviews}
              revealed={raisedSet}
              curtainPhase={juryCurtainPhase}
              napPhase={juryNapPhase}
              audiencePhase={audiencePhase}
              holdRigs={holdJuryRigs}
            />
            <ShowValance phase={juryCurtainPhase} />
            <RoundScoreBadge value={roundDisplay} />
          </div>
        </div>
        {stage === "runway" && curtainOpen && (
          <button
            type="button"
            onClick={() => {
              playSfx("seatTap");
              setStage("pan");
            }}
            className="ui-chip ui-chip-dark absolute bottom-3 right-3 z-10 text-xs backdrop-blur"
          >
            워킹 건너뛰기 <span aria-hidden>›</span>
          </button>
        )}
      </div>

      {/* 아래 점수판: 왼쪽 위 탭으로 참가자와 누적 총점(점수) / 이모티콘 버튼을 바꿔 본다. */}
      <ScoreEmotePanel>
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
      </ScoreEmotePanel>

      {/* 화면 낭독기: 팻말이 오를 때마다 점수를, 끝나면 이번 코디 점수와 누적 총점을 알린다. */}
      <p className="sr-only" aria-live="polite">
        {done
          ? `${participant.name} 이번 코디 ${ranking.total}점, 누적 총점 ${display}점`
          : lastJudge && lastReview
            ? `${JUDGE_LABELS[lastJudge]} ${lastReview.score}점`
            : stage === "runway"
              ? `${participant.name} 런웨이 워킹 중`
              : `${participant.name} 심사 중`}
      </p>
    </Screen>
  );
}
