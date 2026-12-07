"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { JudgeId } from "../../../../lib/judge/judges";
import { JUDGE_INK, judgeImageSrc, PADDLE_BOXES, type Box, type JudgeSet } from "../../../../lib/judge-rig/data";
import { usePrefersReducedMotion } from "../use-count-up";
import { JudgeRig, loadJudgeImages, type JudgeRigOptions } from "./engine";

/**
 * 움직이는 심사위원 한 명. 그림을 불러온 뒤 상자 안에 캔버스를 만들어 WebGL 리그(./engine)를 붙이고, 캔버스 크기에 맞춰 텍스처를 만든다.
 * - raised가 true가 되면 팻말을 들고, false가 되면 내린다(심사석 세트만).
 * - score는 팻말에 그려 넣을 점수다. 들기 전에 정해 두면 팔이 다 올라갔을 때 보인다.
 * 그림을 불러오지 못하거나 WebGL 컨텍스트를 잃으면 움직이지 않는 그림 한 장으로 대신한다(든 팻말에는 점수를 겹쳐 쓴다).
 */
export function JudgeCanvas({
  judgeId,
  set,
  options,
  raised = false,
  score,
  className,
  style,
}: {
  judgeId: JudgeId;
  set: JudgeSet;
  options?: Omit<JudgeRigOptions, "set">;
  raised?: boolean;
  score?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [rig, setRig] = useState<JudgeRig | null>(null);
  const [failed, setFailed] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  // 리그 옵션은 처음 만들 때만 쓴다(자리·잘라 낼 영역은 화면 안에서 바뀌지 않는다).
  const optionsRef = useRef(options);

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
    loadJudgeImages(set, judgeId, judgeImageSrc)
      .then((images) => {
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
      observer?.disconnect();
      created?.destroy();
      canvas.remove();
      setRig(null);
    };
  }, [judgeId, set]);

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

  if (failed) {
    return (
      <StaticJudge judgeId={judgeId} set={set} options={options} raised={raised} score={score} className={className} style={style} />
    );
  }
  return <div ref={boxRef} className={className} style={style} aria-hidden />;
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
}: {
  judgeId: JudgeId;
  set: JudgeSet;
  options?: Omit<JudgeRigOptions, "set">;
  raised: boolean;
  score?: number;
  className?: string;
  style?: CSSProperties;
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
    </div>
  );
}
