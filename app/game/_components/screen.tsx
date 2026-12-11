import type { AnimationEventHandler, CSSProperties, ReactNode } from "react";
import { SoundToggle } from "./sound";

export type Tone = "light" | "dark";

/**
 * 모바일 게임 화면 틀: 위쪽 고정 상태 바, 가운데 스크롤 내용, 아래쪽 고정 행동 바.
 * 메뉴 화면은 밝은 크림색(light), 쇼 화면(주제 공개·심사·연출·시상대)은 밤 무대(dark)를 쓴다.
 * 휴대폰 폭(.phone-frame) 안에서만 쓰므로 화면 크기별 분기(sm: 등)를 두지 않는다.
 */
export function Screen({
  top,
  topWide,
  bottom,
  children,
  className = "",
  center = false,
  tone = "light",
  curtain = false,
  valance = curtain,
  frameClassName = "",
  frameStyle,
  onFrameAnimationEnd,
}: {
  top?: ReactNode;
  /** 상태 바 아래 전체 폭 줄(소리 버튼과 나란히 두지 않는다). */
  topWide?: ReactNode;
  bottom?: ReactNode;
  children: ReactNode;
  className?: string;
  /** 내용이 적은 화면은 세로 가운데에 놓는다. */
  center?: boolean;
  tone?: Tone;
  /** 벨벳 커튼 장식 천을 위한 머리줄 위 여백을 둔다. */
  curtain?: boolean;
  /** curtain을 쓸 때 고정 장식 천을 그린다. 무대 커튼의 아랫단이 남는 화면에서는 끈다. */
  valance?: boolean;
  /** 화면 틀 전체에 주는 클래스·스타일(화면 전환 슬라이드 등). */
  frameClassName?: string;
  frameStyle?: CSSProperties;
  /** 화면 틀의 animationend(안쪽 요소의 animationend도 올라오므로 target으로 거른다). */
  onFrameAnimationEnd?: AnimationEventHandler<HTMLDivElement>;
}) {
  const dark = tone === "dark";
  return (
    <div className={`relative flex min-h-dvh flex-1 flex-col ${dark ? "night-backdrop" : ""} ${frameClassName}`} style={frameStyle} onAnimationEnd={onFrameAnimationEnd}>
      {curtain && valance && <div className="velvet-valance z-40" aria-hidden />}
      {top ? (
        <header
          className={`sticky top-0 z-30 px-4 pb-3 ${curtain ? "pt-[max(2.9rem,env(safe-area-inset-top))]" : "pt-[max(0.85rem,env(safe-area-inset-top))]"} ${dark ? "ui-hud-dark" : "ui-hud"}`}
        >
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">{top}</div>
            <SoundToggle tone={tone} />
          </div>
          {topWide}
        </header>
      ) : (
        <SoundToggle tone={tone} className="absolute right-4 top-[max(0.85rem,env(safe-area-inset-top))] z-[45]" />
      )}
      <main className={`flex flex-1 flex-col px-4 pb-4 ${center ? "justify-center" : ""} ${className}`}>{children}</main>
      {bottom && (
        <footer className="sticky bottom-0 z-30 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2">
          <div className={`ui-dock ${dark ? "ui-dock-dark" : ""}`}>{bottom}</div>
        </footer>
      )}
    </div>
  );
}
