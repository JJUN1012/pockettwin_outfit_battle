"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { JudgeId } from "../../../../lib/judge/judges";
import { judgeImageSrc, type JudgeSet } from "../../../../lib/judge-rig/data";
import { usePrefersReducedMotion } from "../use-count-up";
import { JudgeRig, loadJudgeImages, type JudgeRigOptions } from "./engine";

/**
 * 움직이는 심사위원 한 명. 그림을 불러온 뒤 상자 안에 캔버스를 만들어 WebGL 리그(./engine)를 붙이고, 캔버스 크기에 맞춰 텍스처를 만든다.
 * - raised가 true가 되면 팻말을 들고, false가 되면 내린다(심사석 세트만).
 * - score는 팻말에 그려 넣을 점수다. 들기 전에 정해 두면 팔이 다 올라갔을 때 보인다.
 * 그림을 불러오지 못하면 움직이지 않는 그림 한 장으로 대신한다.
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
          created = new JudgeRig(canvas, judgeId, images, { ...optionsRef.current, set });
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
    const file = set === "free" ? "free" : raised ? "raise" : "rest";
    // eslint-disable-next-line @next/next/no-img-element -- 움직이지 않는 대체 그림(이미 public에 있는 작은 WebP)
    return <img src={judgeImageSrc(judgeId, file)} alt="" className={className} style={{ ...style, objectFit: "cover" }} />;
  }
  return <div ref={boxRef} className={className} style={style} aria-hidden />;
}
