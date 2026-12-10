"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { JudgeId } from "../../../../lib/judge/judges";
import {
  JUDGE_INK,
  judgeImageSrc,
  moodForJudgeScore,
  PADDLE_BOXES,
  RAISE_SCORE_VISIBLE_MS,
  rigFor,
  type Box,
  type JudgeMood,
  type JudgeSet,
} from "../../../../lib/judge-rig/data";
import { usePrefersReducedMotion } from "../use-count-up";
import { JudgeRig, loadJudgeImages, type JudgeRigOptions } from "./engine";

/**
 * 움직이는 심사위원 한 명. 그림을 불러온 뒤 상자 안에 캔버스를 만들어 WebGL 리그(./engine)를 붙이고, 캔버스 크기에 맞춰 텍스처를 만든다.
 * - raised가 true가 되면 팻말을 들고, false가 되면 내린다(심사석 세트만).
 * - score는 팻말에 그려 넣을 점수다. 들기 전에 정해 두면 팔이 다 올라갔을 때 보인다.
 * - hold: true인 동안 그림은 미리 불러오되, 무거운 리그 만들기(텍스처 올리기)는 false가 될 때까지 미룬다.
 *   화면 전환 커튼이 움직이는 동안 메인 스레드를 막아 커튼 천이 끊겨 보이지 않게 하려는 것이다.
 * - 팻말을 들면 점수에 따라 표정이 바뀐다(moodForJudgeScore). 점수가 보이는 시점부터 바뀌고, 머리 옆에 작은 표시가 뜬다.
 * 그림을 불러오지 못하거나 WebGL 컨텍스트를 잃으면 움직이지 않는 그림 한 장으로 대신한다(든 팻말에는 점수를 겹쳐 쓴다).
 */
export function JudgeCanvas({
  judgeId,
  set,
  options,
  raised = false,
  score,
  hold = false,
  className,
  style,
}: {
  judgeId: JudgeId;
  set: JudgeSet;
  options?: Omit<JudgeRigOptions, "set">;
  raised?: boolean;
  score?: number;
  hold?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [rig, setRig] = useState<JudgeRig | null>(null);
  const [failed, setFailed] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  // 리그 옵션은 처음 만들 때만 쓴다(자리·잘라 낼 영역은 화면 안에서 바뀌지 않는다).
  const optionsRef = useRef(options);
  const holdRef = useRef(hold);
  const releaseRef = useRef<(() => void) | null>(null);
  const mood: JudgeMood = set === "jury" && raised && score !== undefined ? moodForJudgeScore(score) : "neutral";
  // 표정은 팻말을 다 들어 점수가 보일 때부터(동작 줄이기에서는 팻말을 바로 드므로 바로).
  const moodDelayMs = reducedMotion ? 0 : RAISE_SCORE_VISIBLE_MS;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    // 리그마다 새 캔버스를 만든다. 리그를 치울 때 WebGL 컨텍스트를 돌려주므로(destroy), 숨겨졌다 다시 보이는 화면
    // (Next가 보존한 페이지)에서 같은 캔버스를 다시 쓰면 잃은 컨텍스트가 돌아와 그릴 수 없다.
    const canvas = document.createElement("canvas");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    box.appendChild(canvas);
    let cancelled = false;
    let created: JudgeRig | null = null;
    let observer: ResizeObserver | null = null;
    const released = new Promise<void>((resolve) => {
      if (holdRef.current) releaseRef.current = resolve;
      else resolve();
    });
    Promise.all([loadJudgeImages(set, judgeId, judgeImageSrc), released])
      .then(([images]) => {
        if (cancelled) return;
        try {
          created = new JudgeRig(canvas, judgeId, images, {
            ...optionsRef.current,
            set,
            onFailure: () => {
              if (!cancelled) setFailed(true);
            },
          });
        } catch (error) {
          console.error(error);
          setFailed(true);
          return;
        }
        const rigRef = created;
        observer = new ResizeObserver(([entry]) => rigRef.resize(entry.contentRect.width, entry.contentRect.height));
        observer.observe(canvas);
        setRig(created);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error(error);
        setFailed(true);
      });
    return () => {
      cancelled = true;
      releaseRef.current = null;
      observer?.disconnect();
      created?.destroy();
      canvas.remove();
      setRig(null);
    };
  }, [judgeId, set]);

  // hold가 풀리면 기다리던 리그 만들기를 시작한다.
  useEffect(() => {
    holdRef.current = hold;
    if (!hold) {
      releaseRef.current?.();
      releaseRef.current = null;
    }
  }, [hold]);

  useEffect(() => {
    rig?.setReducedMotion(reducedMotion);
  }, [rig, reducedMotion]);

  useEffect(() => {
    if (rig && score !== undefined) rig.setScore(score);
  }, [rig, score]);

  useEffect(() => {
    if (!rig) return;
    if (raised) rig.raise(performance.now());
    else rig.lower(performance.now());
  }, [rig, raised]);

  // 팻말 들기·내리기 다음에 둔다(내리기가 표정을 되돌린 뒤 새 표정을 예약한다).
  useEffect(() => {
    if (!rig) return;
    rig.setMood(mood, performance.now() + (mood === "neutral" ? 0 : moodDelayMs));
  }, [rig, mood, moodDelayMs]);

  if (failed) {
    return (
      <StaticJudge judgeId={judgeId} set={set} options={options} raised={raised} score={score} className={className} style={style}>
        <MoodMark judgeId={judgeId} set={set} options={options} mood={mood} delayMs={moodDelayMs} />
      </StaticJudge>
    );
  }
  return (
    <div className={className} style={style} aria-hidden>
      <div ref={boxRef} className="h-full w-full" />
      <MoodMark judgeId={judgeId} set={set} options={options} mood={mood} delayMs={moodDelayMs} />
    </div>
  );
}

/**
 * 머리 옆에 뜨는 작은 표정 표시(직접 그린 SVG): happy 반짝임, bored 말줄임, angry 화난 표시.
 * 그림 좌표(얼굴 가운데·크기)를 리그와 같은 영역(crop + 여백) 기준 %로 옮겨, 팔을 든 반대쪽(오른쪽 위)에 둔다.
 */
function MoodMark({
  judgeId,
  set,
  options,
  mood,
  delayMs,
}: {
  judgeId: JudgeId;
  set: JudgeSet;
  options?: Omit<JudgeRigOptions, "set">;
  mood: JudgeMood;
  delayMs: number;
}) {
  if (mood === "neutral" || set !== "jury") return null;
  const { head, headR } = rigFor(set, judgeId);
  const crop: Box = options?.crop ?? [0, 0, 1, 1];
  const pad = options?.pad ?? 0.06;
  const view: Box = [crop[0] - pad, crop[1] - pad, crop[2] + pad, crop[3] + pad];
  const x = head[0] + headR[0] * 0.78;
  const y = head[1] - headR[1] * 1.0;
  return (
    <span
      key={mood}
      className={`judge-mood-mark is-${mood}`}
      style={{
        left: `${((x - view[0]) / (view[2] - view[0])) * 100}%`,
        top: `${((y - view[1]) / (view[3] - view[1])) * 100}%`,
        animationDelay: `${delayMs}ms`,
      }}
    >
      {mood === "happy" && (
        <svg viewBox="0 0 40 40" className="h-full w-full">
          <path d="M14 4 L16.5 12.5 L25 15 L16.5 17.5 L14 26 L11.5 17.5 L3 15 L11.5 12.5 Z" fill="#ffd86b" stroke="#c9902a" strokeWidth="1" />
          <path d="M30 20 L31.6 25.4 L37 27 L31.6 28.6 L30 34 L28.4 28.6 L23 27 L28.4 25.4 Z" fill="#fff0b8" stroke="#c9902a" strokeWidth="0.8" />
        </svg>
      )}
      {mood === "bored" && (
        <svg viewBox="0 0 40 40" className="h-full w-full">
          <path d="M6 10 h28 a5 5 0 0 1 5 5 v8 a5 5 0 0 1 -5 5 h-18 l-6 6 v-6 h-4 a5 5 0 0 1 -5 -5 v-8 a5 5 0 0 1 5 -5 z" fill="#f4efe6" stroke="#9a92a8" strokeWidth="1.2" />
          {[12, 20, 28].map((cx) => (
            <circle key={cx} cx={cx} cy="19" r="2.3" fill="#7b7290" />
          ))}
        </svg>
      )}
      {mood === "angry" && (
        <svg viewBox="0 0 40 40" className="h-full w-full" fill="none" stroke="#e5364f" strokeWidth="4.2" strokeLinecap="round">
          <path d="M8 16 Q14 14 16 8" />
          <path d="M24 8 Q26 14 32 16" />
          <path d="M32 24 Q26 26 24 32" />
          <path d="M16 32 Q14 26 8 24" />
        </svg>
      )}
    </span>
  );
}

/**
 * 움직이지 않는 대체 그림. 리그와 같은 영역(crop + 여백)을 보여 주고, 심사석에서 팻말을 들면 점수를 팻말 면에 겹쳐 쓴다.
 * 점수는 그림과 따로 그리므로 그림 파일까지 못 불러와도 점수는 보인다.
 */
function StaticJudge({
  judgeId,
  set,
  options,
  raised,
  score,
  className,
  style,
  children,
}: {
  judgeId: JudgeId;
  set: JudgeSet;
  options?: Omit<JudgeRigOptions, "set">;
  raised: boolean;
  score?: number;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  // 실패한 그림 주소. 팔을 내린 그림이 실패해도 든 그림은 다시 시도한다.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const crop: Box = options?.crop ?? [0, 0, 1, 1];
  const pad = options?.pad ?? 0.06;
  const view: Box = [crop[0] - pad, crop[1] - pad, crop[2] + pad, crop[3] + pad];
  const viewW = view[2] - view[0];
  const viewH = view[3] - view[1];
  const percent = (value: number) => `${value * 100}%`;
  const place = ([x0, y0, x1, y1]: Box): CSSProperties => ({
    position: "absolute",
    left: percent((x0 - view[0]) / viewW),
    top: percent((y0 - view[1]) / viewH),
    width: percent((x1 - x0) / viewW),
    height: percent((y1 - y0) / viewH),
  });
  const src = judgeImageSrc(judgeId, set === "free" ? "free" : raised ? "raise" : "rest");
  const imageFailed = failedSrc === src;
  const showScore = set === "jury" && raised && score !== undefined;
  const paddle = PADDLE_BOXES[judgeId].raise;
  return (
    <div className={className} style={{ ...style, overflow: "hidden" }} aria-hidden>
      <div style={{ position: "relative", width: "100%", height: "100%", containerType: "size" }}>
        {!imageFailed && (
          // eslint-disable-next-line @next/next/no-img-element -- 움직이지 않는 대체 그림(이미 public에 있는 작은 WebP)
          <img src={src} alt="" style={{ ...place([0, 0, 1, 1]), maxWidth: "none" }} onError={() => setFailedSrc(src)} />
        )}
        {showScore && (
          <span
            style={{
              ...place(paddle),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: JUDGE_INK[judgeId],
              background: imageFailed ? "#fbf4e8" : undefined,
              borderRadius: imageFailed ? "0.4em" : undefined,
              fontFamily: "Arial, sans-serif",
              fontWeight: 900,
              lineHeight: 1,
              fontSize: `${((paddle[3] - paddle[1]) / viewH) * 62}cqh`,
            }}
          >
            {score}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}
