import { ROUND_COUNT } from "../../../lib/game/types";
import type { Tone } from "./screen";

/** 라운드 진행 표시: 가는 선 위의 점 세 개, 현재 라운드는 긴 알약 */
export function RoundProgress({ round, tone = "light", className = "" }: { round: number; tone?: Tone; className?: string }) {
  const dark = tone === "dark";
  return (
    <div className={`flex items-center gap-3 ${className}`} aria-label={`라운드 ${round} / ${ROUND_COUNT}`}>
      <span className={`ui-label ${dark ? "text-gold" : "text-ink-soft"}`} aria-hidden>
        Round
      </span>
      <ol className="flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: ROUND_COUNT }, (_, index) => {
          const step = index + 1;
          const now = step === round;
          const done = step < round;
          return (
            <li
              key={step}
              className={`flex h-6 items-center justify-center rounded-full transition-all ${
                now ? "w-9" : "w-6"
              } ${
                now
                  ? dark ? "bg-cream text-ink" : "bg-ink text-cream"
                  : done
                    ? dark ? "bg-white/25 text-cream" : "bg-ink/15 text-ink"
                    : dark ? "border border-white/20 text-cream/40" : "border border-ink/15 text-ink/35"
              }`}
            >
              <span className="ui-numeral text-sm leading-none">{step}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** 상태 바: 라운드 번호 + 주제 */
export function ThemeHud({ round, title, tone = "light" }: { round: number; title: string; tone?: Tone }) {
  const dark = tone === "dark";
  return (
    <div className="flex items-center gap-2.5">
      <span
        className={`flex h-9 shrink-0 items-baseline gap-1 rounded-full px-3 pt-1.5 ${dark ? "bg-cream text-ink" : "bg-ink text-cream"}`}
        aria-label={`라운드 ${round} / ${ROUND_COUNT}`}
      >
        <span className="ui-label text-[0.6rem] opacity-70" aria-hidden>R</span>
        <span className="ui-numeral text-lg leading-none" aria-hidden>{round}</span>
        <span className="ui-numeral text-xs leading-none opacity-50" aria-hidden>/{ROUND_COUNT}</span>
      </span>
      <span className={`ui-chip h-9 min-w-0 flex-1 ${dark ? "ui-chip-dark" : ""}`}>
        <span className={`ui-label shrink-0 text-[0.58rem] ${dark ? "text-gold" : "text-rose"}`}>Theme</span>
        <span className="truncate font-display text-[0.92rem] font-bold">{title}</span>
      </span>
    </div>
  );
}
