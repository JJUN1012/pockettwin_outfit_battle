import { ROUND_COUNT } from "../../../lib/game/types";

/** 라운드 진행 표시: 라운드마다 동그라미 단계가 이어지는 진행 줄 */
export function RoundProgress({ round, className = "" }: { round: number; className?: string }) {
  return (
    <div className={`pt-pill gap-1 px-2.5 py-1.5 ${className}`} aria-label={`라운드 ${round} / ${ROUND_COUNT}`}>
      {Array.from({ length: ROUND_COUNT }, (_, index) => {
        const step = index + 1;
        const state = step < round ? "done" : step === round ? "now" : "next";
        return (
          <span key={step} className="flex items-center gap-1" aria-hidden>
            {index > 0 && <span className={`h-1 w-4 rounded-full ${step <= round ? "bg-lav-400" : "bg-lav-200"}`} />}
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-sm ${
                state === "done"
                  ? "bg-lav-400 text-white"
                  : state === "now"
                    ? "bg-lav-500 text-white ring-4 ring-lav-200"
                    : "bg-lav-100 text-lav-300"
              }`}
            >
              {state === "done" ? "✓" : step}
            </span>
          </span>
        );
      })}
    </div>
  );
}

export function RoundBadge({ round, className = "" }: { round: number; className?: string }) {
  return (
    <span className={`pt-pill shrink-0 text-sm text-lav-600 ${className}`}>
      <span className="text-butter-deep">✦</span> R{round}/{ROUND_COUNT}
    </span>
  );
}

/** 상태 바: 라운드 배지 + 주제 알약 */
export function ThemeHud({ round, title }: { round: number; title: string }) {
  return (
    <div className="flex items-center gap-2">
      <RoundBadge round={round} />
      <span className="pt-pill min-w-0 flex-1 text-sm text-ink">
        <span className="shrink-0 text-blush-deep">♥</span>
        <span className="truncate">{title}</span>
      </span>
    </div>
  );
}
