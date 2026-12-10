"use client";

import { useEffect, useLayoutEffect, useRef, type AnimationEvent, type CSSProperties, type ReactNode } from "react";
import { clothSettled } from "../../../lib/game/curtain-motion";
import { playSfx } from "../../../lib/sound/engine";
import type { SfxId } from "../../../lib/sound/manifest";
import { addClothKicks, cancelClothKicks, CurtainCloth } from "./curtain-cloth";
import { usePrefersReducedMotion } from "./use-count-up";

/**
 * 화면 전체를 덮는 벨벳 무대 커튼. 휴대폰 폭 안에 고정(fixed)으로 겹친다.
 * 주름 천은 WebGL 셰이더(./curtain-cloth)가 그린다: 벨벳 빛과 털결, 위는 고정되고 아래로 갈수록 늦게 흔들리는 천.
 * WebGL을 쓸 수 없으면 CSS로 그린 주름 천(.stage-curtain-fold)을 그대로 보여 준다.
 * transform이 걸린 조상(화면 슬라이드 등) 안에 두면 fixed 기준이 그 조상으로 바뀌므로, 변형되지 않는 자리에 렌더링한다.
 * 커튼 아랫단은 쇼 화면 위쪽 장식 천(.velvet-valance)과 같은 모양이라, 위로 올라가 아랫단만 남으면 장식 천이 된다.
 * 닫혀 있을 때는 주름 천이 화면 전체를 가리고 아랫단은 화면 아래 밖에 있다(올라갈 때 화면 안으로 들어온다).
 *
 * - rise-to-valance: 닫혀 있다가 위로 올라가 아랫단(장식 천)만 화면 위쪽에 남고 딸깍 고정된다(주제 공개, 심사 연출 시작).
 * - drop: 화면 위에서 점점 빨라지며 떨어져 바닥에 닿고, 아랫자락이 느슨해지며 출렁인다(매칭 완료 뒤, 라운드 사이, 심사 시작 버튼).
 * - closed: 닫힌 채로 있다(무대 세팅 중). children을 커튼 위에 보여 준다.
 *
 * 애니메이션 시간은 lib/game/transitions.ts 값을 받아 쓴다.
 * onDone은 커튼 움직임이 실제로 끝난 뒤(animationend) 한 번 부른다. 다음 화면 진입을 여기에 연결하면
 * 메인 스레드가 밀려도 커튼이 다 닫히기 전에 넘어가지 않는다. animationend가 오지 않을 때를 대비해,
 * 커튼이 나타난 시점(애니메이션이 시작되면 그 시점)부터 잰 여유 타이머로도 한 번 부른다.
 * 동작 줄이기에서는 지연 없이 바로 끝 상태가 되고 onDone도 바로 불린다.
 */
export type CurtainMode = "rise-to-valance" | "drop" | "closed";

/** 올라갈 때의 감속·되튐과 내려올 때의 가속·되튐은 키프레임 구간마다 정한다(globals.css). */
const ANIMATION: Record<Exclude<CurtainMode, "closed">, { name: string; easing: string }> = {
  "rise-to-valance": { name: "curtain-rise-valance", easing: "linear" },
  drop: { name: "curtain-drop", easing: "linear" },
};
/** animationend가 오지 않을 때 onDone을 부르는 여유 시간. */
const DONE_FALLBACK_MARGIN_MS = 500;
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
  const foldsRef = useRef<HTMLDivElement>(null);

  // 벨벳 천 캔버스. 그리기 전에(layout effect) 첫 장을 그려서, 앞 화면의 커튼에서 넘어올 때 CSS 천이 번쩍 보이지 않게 한다.
  useLayoutEffect(() => {
    const folds = foldsRef.current;
    // 동작 줄이기에서 올라가는 커튼은 처음부터 장식 천 자리에 있으므로 천을 그릴 필요가 없다.
    if (!folds || (reducedMotion && mode === "rise-to-valance")) return;
    const canvas = document.createElement("canvas");
    canvas.className = "stage-curtain-canvas";
    let cloth: CurtainCloth | null = null;
    let frame = 0;
    let observer: ResizeObserver | null = null;
    const stop = () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      cloth?.destroy();
      cloth = null;
      canvas.remove();
      delete folds.dataset.gl;
    };
    try {
      cloth = new CurtainCloth(canvas, stop);
    } catch (error) {
      console.warn(error);
      return;
    }
    folds.appendChild(canvas);
    folds.dataset.gl = "on";
    const now = performance.now();
    const startAt = now + delay;
    const endAt = startAt + duration;
    const animated = !reducedMotion;
    cloth.setMotion({ mode, startAt, endAt });
    if (animated) addClothKicks(mode, startAt, endAt, now);
    cloth.resize(folds.clientWidth, folds.clientHeight);
    cloth.draw(now, !animated);
    observer = new ResizeObserver(([entry]) => {
      cloth?.resize(entry.contentRect.width, entry.contentRect.height);
      cloth?.draw(performance.now(), !animated);
    });
    observer.observe(folds);
    if (animated) {
      const tick = (time: number) => {
        if (!cloth) return;
        // 올라가 장식 천이 된 뒤에는 천이 화면 밖이라 그리기를 멈추고 WebGL을 돌려준다(심사위원 그림이 쓴다).
        if (clothSettled(mode, time, endAt)) {
          stop();
          return;
        }
        cloth.draw(time);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }
    return () => {
      stop();
      if (animated) cancelClothKicks(mode, startAt, endAt);
    };
  }, [mode, delay, duration, reducedMotion]);

  function finish() {
    if (doneRef.current || !onDoneRef.current) return;
    doneRef.current = true;
    onDoneRef.current();
  }

  const fallbackRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (mode === "closed") return;
    fallbackRef.current = setTimeout(finish, delay + duration + DONE_FALLBACK_MARGIN_MS);
    return () => {
      clearTimeout(fallbackRef.current);
      // 화면이 숨겨졌다 돌아오면 커튼 애니메이션이 처음부터 다시 돈다.
      doneRef.current = false;
    };
  }, [mode, delay, duration]);

  function handleAnimationEnd(event: AnimationEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) finish();
  }

  function handleAnimationStart(event: AnimationEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    // 메인 스레드가 밀려 애니메이션이 늦게 시작했으면 여유 타이머도 실제 시작 시점부터 다시 잰다
    // (그러지 않으면 커튼이 다 움직이기 전에 onDone이 불릴 수 있다). animationstart는 지연이 끝난 뒤 온다.
    if (mode !== "closed") {
      clearTimeout(fallbackRef.current);
      fallbackRef.current = setTimeout(finish, duration + DONE_FALLBACK_MARGIN_MS);
    }
    if (duration > 0 && !reducedMotion && sound) playSfx(sound);
  }

  const style: CSSProperties | undefined =
    mode === "closed"
      ? undefined
      : {
          // 동작 줄이기: 시간이 1ms라 첫 프레임에 끝 상태가 되고 animationend가 바로 온다.
          animation: `${ANIMATION[mode].name} ${Math.max(duration, 1)}ms ${ANIMATION[mode].easing} ${delay}ms both`,
        };
  // 내려오는 동안과 닫혀 있는 동안에는 아래 화면을 누르지 못하게 막는다.
  const blocking = mode === "drop" || mode === "closed";
  return (
    <div
      className={`fixed inset-0 z-50 mx-auto max-w-[440px] overflow-hidden ${blocking ? "" : "pointer-events-none"}`}
    >
      <div className="stage-curtain" style={style} onAnimationStart={handleAnimationStart} onAnimationEnd={handleAnimationEnd} aria-hidden>
        <div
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
                  "--fold-sway": `${(index % 2 === 0 ? 1 : -1) * (1 + (index % 5) * 0.4)}deg`,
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
