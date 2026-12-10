"use client";

import { useEffect, useRef, type AnimationEvent, type CSSProperties, type ReactNode } from "react";
import { playSfx } from "../../../lib/sound/engine";
import type { SfxId } from "../../../lib/sound/manifest";
import { usePrefersReducedMotion } from "./use-count-up";

/**
 * 화면 전체를 덮는 벨벳 무대 커튼(직접 그린 CSS 그림). 휴대폰 폭 안에 고정(fixed)으로 겹친다.
 * transform이 걸린 조상(화면 슬라이드 등) 안에 두면 fixed 기준이 그 조상으로 바뀌므로, 변형되지 않는 자리에 렌더링한다.
 * 커튼 아랫단은 쇼 화면 위쪽 장식 천(.velvet-valance)과 같은 모양이라, 위로 올라가 아랫단만 남으면 장식 천이 된다.
 * 닫혀 있을 때는 주름 천이 화면 전체를 가리고 아랫단은 화면 아래 밖에 있다(올라갈 때 화면 안으로 들어온다).
 *
 * - rise-to-valance: 닫혀 있다가 위로 올라가 아랫단(장식 천)만 화면 위쪽에 남고 딸깍 고정된다(주제 공개, 심사 연출 시작).
 * - drop: 화면 위에서 내려와 바닥에 살포시 내려앉는다(매칭 완료 뒤, 라운드 사이, 심사 시작 버튼).
 * - closed: 닫힌 채로 있다(무대 세팅 중). children을 커튼 위에 보여 준다.
 *
 * 애니메이션 시간은 lib/game/transitions.ts 값을 받아 쓴다.
 * onDone은 커튼 움직임이 실제로 끝난 뒤(animationend) 한 번 부른다. 다음 화면 진입을 여기에 연결하면
 * 메인 스레드가 밀려도 커튼이 다 닫히기 전에 넘어가지 않는다. animationend가 오지 않을 때를 대비해,
 * 커튼이 나타난 시점부터 잰 여유 타이머로도 한 번 부른다.
 * 동작 줄이기에서는 지연 없이 바로 끝 상태가 되고 onDone도 바로 불린다.
 */
export type CurtainMode = "rise-to-valance" | "drop" | "closed";

/** 올라갈 때의 감속·되튐은 키프레임 구간마다 정한다(globals.css). 내려올 때는 바닥 가까이에서 길게 감속한다. */
const ANIMATION: Record<Exclude<CurtainMode, "closed">, { name: string; easing: string }> = {
  "rise-to-valance": { name: "curtain-rise-valance", easing: "linear" },
  drop: { name: "curtain-drop", easing: "cubic-bezier(0.42, 0.04, 0.12, 1)" },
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

  function finish() {
    if (doneRef.current || !onDoneRef.current) return;
    doneRef.current = true;
    onDoneRef.current();
  }

  useEffect(() => {
    if (mode === "closed") return;
    const timer = setTimeout(finish, delay + duration + DONE_FALLBACK_MARGIN_MS);
    return () => {
      clearTimeout(timer);
      // 화면이 숨겨졌다 돌아오면 커튼 애니메이션이 처음부터 다시 돈다.
      doneRef.current = false;
    };
  }, [mode, delay, duration]);

  function handleAnimationEnd(event: AnimationEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) finish();
  }

  function handleAnimationStart(event: AnimationEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && duration > 0 && !reducedMotion && sound) playSfx(sound);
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
          <div className="stage-curtain-folds">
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
