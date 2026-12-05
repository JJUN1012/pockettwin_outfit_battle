import type { ReactNode } from "react";

/**
 * 모바일 게임 화면 틀: 위쪽 고정 상태 바, 가운데 스크롤 내용, 아래쪽 고정 행동 바.
 * 휴대폰 폭(.phone-frame) 안에서만 쓰므로 화면 크기별 분기(sm: 등)를 두지 않는다.
 */
export function Screen({
  top,
  bottom,
  children,
  className = "",
  center = false,
}: {
  top?: ReactNode;
  bottom?: ReactNode;
  children: ReactNode;
  className?: string;
  /** 내용이 적은 화면은 세로 가운데에 놓는다. */
  center?: boolean;
}) {
  return (
    <div className="flex min-h-dvh flex-1 flex-col">
      {top && <header className="pt-hud sticky top-0 z-30 px-3 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]">{top}</header>}
      <main className={`flex flex-1 flex-col px-3 pb-4 ${center ? "justify-center" : ""} ${className}`}>{children}</main>
      {bottom && (
        <footer className="sticky bottom-0 z-30 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          <div className="pt-dock">{bottom}</div>
        </footer>
      )}
    </div>
  );
}
