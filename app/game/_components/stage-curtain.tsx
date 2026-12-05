import type { CSSProperties, ReactNode } from "react";

/**
 * 화면 전체를 덮는 벨벳 무대 커튼(직접 그린 CSS 그림). 휴대폰 폭 안에 고정(fixed)으로 겹친다.
 * 커튼 아랫단은 쇼 화면 위쪽 장식 천(.velvet-valance)과 같은 모양이라, 위로 올라가 아랫단만 남으면 장식 천이 된다.
 * 닫혀 있을 때는 주름 천이 화면 전체를 가리고 아랫단은 화면 아래 밖에 있다(올라갈 때 화면 안으로 들어온다).
 *
 * - rise-to-valance: 닫혀 있다가 위로 올라가 아랫단(장식 천)만 화면 위쪽에 남고 딸깍 고정된다(주제 공개, 심사 연출 시작).
 * - drop: 화면 위에서 내려와 바닥에 살포시 내려앉는다(매칭 완료 뒤, 라운드 사이, 심사 시작 버튼).
 * - closed: 닫힌 채로 있다(무대 세팅 중). children을 커튼 위에 보여 준다.
 *
 * 애니메이션 시간은 lib/game/transitions.ts 값을 받아 쓴다. 동작 줄이기에서는 전역 규칙으로 바로 끝 상태가 된다.
 */
export type CurtainMode = "rise-to-valance" | "drop" | "closed";

/** 올라갈 때의 감속·되튐은 키프레임 구간마다 정한다(globals.css). 내려올 때는 바닥 가까이에서 길게 감속한다. */
const ANIMATION: Record<Exclude<CurtainMode, "closed">, { name: string; easing: string }> = {
  "rise-to-valance": { name: "curtain-rise-valance", easing: "linear" },
  drop: { name: "curtain-drop", easing: "cubic-bezier(0.42, 0.04, 0.12, 1)" },
};

export function StageCurtain({
  mode,
  durationMs = 0,
  delayMs = 0,
  children,
}: {
  mode: CurtainMode;
  durationMs?: number;
  delayMs?: number;
  children?: ReactNode;
}) {
  const style: CSSProperties | undefined =
    mode === "closed"
      ? undefined
      : {
          animation: `${ANIMATION[mode].name} ${durationMs}ms ${ANIMATION[mode].easing} ${delayMs}ms both`,
        };
  // 내려오는 동안과 닫혀 있는 동안에는 아래 화면을 누르지 못하게 막는다.
  const blocking = mode === "drop" || mode === "closed";
  return (
    <div
      className={`fixed inset-0 z-50 mx-auto max-w-[440px] overflow-hidden ${blocking ? "" : "pointer-events-none"}`}
    >
      <div className="stage-curtain" style={style} aria-hidden>
        <div className="stage-curtain-folds" />
        <div className="stage-curtain-hem" />
      </div>
      {children && <div className="absolute inset-0 flex items-center justify-center text-cream">{children}</div>}
    </div>
  );
}
