"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { clothSettled, curtainOffsetPx, snapToDevicePixel } from "../../../lib/game/curtain-motion";
import { playSfx } from "../../../lib/sound/engine";
import type { SfxId } from "../../../lib/sound/manifest";
import { addClothKicks, cancelClothKicks, CurtainCloth } from "./curtain-cloth";
import { usePrefersReducedMotion } from "./use-count-up";

/**
 * 화면 전체를 덮는 벨벳 무대 커튼. 휴대폰 폭 안에 고정(fixed)으로 겹친다.
 * 큰 뷰포트(lvh) 기준 높이라 모바일 주소창이 들어가고 나와도 커튼 크기가 바뀌지 않는다.
 * 주름 천과 아랫단 레이스는 WebGL 셰이더(./curtain-cloth)가 한 캔버스에 그린다: 위는 고정되고 아래로 갈수록 늦게
 * 흔들리는 천, 그 흔들림을 그대로 이어받아 붙어 움직이는 레이스.
 * WebGL을 쓸 수 없으면 CSS로 그린 주름 천(.stage-curtain-fold)과 아랫단(.stage-curtain-hem)을 그대로 보여 준다.
 * transform이 걸린 조상(화면 슬라이드 등) 안에 두면 fixed 기준이 그 조상으로 바뀌므로, 변형되지 않는 자리에 렌더링한다.
 * 커튼 아랫단은 쇼 화면 위쪽 장식 천(.velvet-valance)과 같은 모양이라, 위로 올라가 아랫단만 남으면 장식 천이 된다.
 * 닫혀 있을 때는 주름 천이 화면 전체를 가리고 아랫단은 화면 아래 밖에 있다(올라갈 때 화면 안으로 들어온다).
 *
 * - rise-to-valance: 닫혀 있다가 위로 올라가 아랫단(장식 천)만 화면 위쪽에 남고 딸깍 고정된다(주제 공개, 심사 연출 시작).
 * - drop: 화면 위에서 점점 빨라지며 떨어져 바닥에 닿고, 아랫자락이 느슨해지며 출렁인다(매칭 완료 뒤, 라운드 사이, 심사 시작 버튼).
 * - closed: 닫힌 채로 있다(무대 세팅 중). children을 커튼 위에 보여 준다.
 *
 * 애니메이션 시간은 lib/game/transitions.ts 값을 받아 쓴다.
 * 커튼 위치는 CSS 애니메이션이 아니라 천을 그리는 같은 프레임 루프에서 정한다(curtainOffsetPx).
 * - 매 프레임 화면 픽셀 경계에 맞춰 놓는다: 픽셀 사이에 놓이면 브라우저가 천 그림 전체를 이웃 픽셀과 섞어 다시 그려
 *   선명했다 흐렸다 하며 천 전체가 지직거려 보인다.
 * - 위치와 천의 흔들림이 같은 시각으로 함께 움직인다(따로 돌면 엇박자로 끊겨 보인다).
 * onDone은 커튼이 끝 위치에 닿은 프레임에 한 번 부른다. 다음 화면 진입을 여기에 연결하면 메인 스레드가 밀려도
 * 커튼이 다 닫히기 전에 넘어가지 않는다. 숨겨진 탭처럼 프레임이 오지 않을 때를 대비해 여유 타이머로도 한 번 부른다.
 * 동작 줄이기에서는 지연 없이 바로 끝 상태가 되고 onDone도 바로 불린다.
 */
export type CurtainMode = "rise-to-valance" | "drop" | "closed";

/** 프레임이 오지 않을 때 onDone을 부르는 여유 시간. */
const DONE_FALLBACK_MARGIN_MS = 500;
/** 아랫단 높이(rem). globals.css .stage-curtain-hem과 같다. */
const HEM_REM = 2.1;
/** 레이스 그림자가 아랫단 아래로 번지는 자리(rem). 캔버스를 이만큼 더 길게 둔다. */
const LACE_SHADOW_REM = 0.75;
/** 첫 그리기 전(서버 렌더 등)의 위치. 효과가 바로 px 값으로 바꾼다. */
const INITIAL_TRANSFORM: Record<CurtainMode, string | undefined> = {
  drop: "translateY(calc(-100% - 1rem))",
  "rise-to-valance": undefined,
  closed: undefined,
};
const FOLD_WIDTHS = [9, 8, 6, 9, 7, 8, 6, 9, 8, 7, 6, 8, 9, 7];

export function StageCurtain({
  mode,
  durationMs = 0,
  delayMs = 0,
  sound,
  onDone,
  children,
}: {
  mode: CurtainMode;
  durationMs?: number;
  delayMs?: number;
  sound?: SfxId;
  onDone?: () => void;
  children?: ReactNode;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });
  const delay = reducedMotion ? 0 : delayMs;
  const duration = reducedMotion ? 0 : durationMs;
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  });
  const curtainRef = useRef<HTMLDivElement>(null);
  const clothRef = useRef<HTMLDivElement>(null);
  const foldsRef = useRef<HTMLDivElement>(null);

  function finish() {
    if (doneRef.current || !onDoneRef.current) return;
    doneRef.current = true;
    onDoneRef.current();
  }
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  });

  // 커튼 위치와 벨벳 천을 한 프레임 루프에서 움직인다. 그리기 전에(layout effect) 첫 위치와 첫 장을 정해서,
  // 앞 화면의 커튼에서 넘어올 때 CSS 천이나 엉뚱한 위치가 번쩍 보이지 않게 한다.
  useLayoutEffect(() => {
    const curtain = curtainRef.current;
    const clothBox = clothRef.current;
    const folds = foldsRef.current;
    if (!curtain || !clothBox || !folds) return;
    const moving = mode !== "closed";
    const instant = reducedMotion || duration === 0;
    const now = performance.now();
    const startAt = now + delay;
    const endAt = startAt + duration;
    const remPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

    // ---- 커튼 위치 ----
    let lastTransform = "";
    if (mode === "closed") curtain.style.transform = "";
    const place = (progress: number) => {
      if (mode === "closed") return;
      const y = curtainOffsetPx(mode, progress, curtain.offsetHeight, remPx, HEM_REM * remPx);
      const transform = `translate3d(0, ${snapToDevicePixel(y, window.devicePixelRatio || 1)}px, 0)`;
      if (transform !== lastTransform) {
        curtain.style.transform = transform;
        lastTransform = transform;
      }
    };
    let arrived = !moving;
    let soundPlayed = false;
    let doneTimer: ReturnType<typeof setTimeout> | undefined;
    if (moving) {
      if (instant) {
        place(1);
        arrived = true;
        doneTimer = setTimeout(() => finishRef.current(), 0);
      } else {
        place(0);
        // 숨겨진 탭처럼 프레임이 오지 않을 때를 대비한 여유 타이머.
        doneTimer = setTimeout(() => finishRef.current(), delay + duration + DONE_FALLBACK_MARGIN_MS);
      }
    }
    const moveTo = (time: number) => {
      if (arrived) return;
      if (!soundPlayed && time >= startAt) {
        soundPlayed = true;
        if (soundRef.current) playSfx(soundRef.current);
      }
      const progress = (time - startAt) / duration;
      place(progress);
      if (progress >= 1) {
        arrived = true;
        finishRef.current();
      }
    };

    // ---- 벨벳 천 ----
    // 동작 줄이기에서 올라가는 커튼은 처음부터 장식 천 자리에 있으므로 천을 그릴 필요가 없다.
    let cloth: CurtainCloth | null = null;
    const canvas = document.createElement("canvas");
    canvas.className = "stage-curtain-canvas";
    const stopCloth = () => {
      cloth?.destroy();
      cloth = null;
      canvas.remove();
      delete clothBox.dataset.gl;
    };
    // 캔버스는 주름 천(양옆 여유 포함) 폭에, 천 + 레이스 + 그림자 여유 높이다.
    let clothWidth = folds.clientWidth;
    let clothHeight = folds.clientHeight;
    const fit = () => {
      cloth?.resize(clothWidth, clothHeight + (HEM_REM + LACE_SHADOW_REM) * remPx, clothHeight, remPx);
    };
    const clothAnimated = !reducedMotion;
    let kicksAdded = false;
    if (!(reducedMotion && mode === "rise-to-valance")) {
      try {
        cloth = new CurtainCloth(canvas, stopCloth);
      } catch (error) {
        console.warn(error);
      }
    }
    if (cloth) {
      clothBox.appendChild(canvas);
      clothBox.dataset.gl = "on";
      cloth.setMotion({ mode, startAt, endAt });
      if (clothAnimated) {
        addClothKicks(mode, startAt, endAt, now);
        kicksAdded = true;
      }
      fit();
      cloth.draw(now, !clothAnimated);
    }
    const observer = new ResizeObserver(() => {
      const width = folds.clientWidth;
      const height = folds.clientHeight;
      if (width === clothWidth && height === clothHeight) return;
      clothWidth = width;
      clothHeight = height;
      // 캔버스를 떼어 낸 뒤에도 화면 높이가 바뀌면 CSS 아랫단을 장식 천 자리에 맞춘다.
      if (arrived && mode === "rise-to-valance") place(1);
      fit();
      cloth?.draw(performance.now(), !clothAnimated);
    });
    observer.observe(folds);

    // ---- 한 프레임 루프 ----
    let frame = 0;
    const tick = (time: number) => {
      moveTo(time);
      if (cloth) {
        // 올라가 장식 천이 된 뒤에는 천이 화면 밖이라 그리기를 멈추고 WebGL을 돌려준다(심사위원 그림이 쓴다).
        if (clothSettled(mode, time, endAt)) stopCloth();
        else cloth.draw(time);
      }
      if (!arrived || (cloth && clothAnimated)) frame = requestAnimationFrame(tick);
    };
    if (!arrived || (cloth && clothAnimated)) frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(doneTimer);
      observer.disconnect();
      stopCloth();
      if (kicksAdded) cancelClothKicks(mode, startAt, endAt);
      // 화면이 숨겨졌다 돌아오면(개발 모드 다시 마운트 등) 커튼이 처음부터 다시 움직인다.
      doneRef.current = false;
    };
  }, [mode, delay, duration, reducedMotion]);

  const style: CSSProperties | undefined = INITIAL_TRANSFORM[mode] ? { transform: INITIAL_TRANSFORM[mode] } : undefined;
  // 내려오는 동안과 닫혀 있는 동안에는 아래 화면을 누르지 못하게 막는다.
  const blocking = mode === "drop" || mode === "closed";
  return (
    <div
      className={`fixed inset-0 z-50 mx-auto max-w-[440px] overflow-hidden ${blocking ? "" : "pointer-events-none"}`}
    >
      <div ref={curtainRef} className="stage-curtain" style={style} aria-hidden>
        <div
          ref={clothRef}
          className="stage-curtain-cloth"
          data-motion={reducedMotion || (mode !== "closed" && duration === 0) ? undefined : mode}
          style={{ "--curtain-duration": `${duration}ms`, "--curtain-delay": `${delay}ms` } as CSSProperties}
        >
          <div ref={foldsRef} className="stage-curtain-folds">
            {FOLD_WIDTHS.map((width, index) => (
              <div
                key={index}
                className="stage-curtain-fold"
                style={{
                  "--fold-width": width,
                  "--fold-light": `${94 + (index * 7) % 15}%`,
                  "--fold-sway": `${(index % 2 === 0 ? 0.5 : -0.5) * (1 + (index % 5) * 0.4)}deg`,
                  "--fold-offset": `${(index * 17) % 90}ms`,
                  "--fold-breath": `${4.6 + (index % 6) * 0.4}s`,
                  "--fold-phase": `-${index * 0.43}s`,
                } as CSSProperties}
              />
            ))}
          </div>
          <div className="stage-curtain-hem" />
        </div>
      </div>
      {children && <div className="absolute inset-0 flex items-center justify-center text-cream">{children}</div>}
    </div>
  );
}
