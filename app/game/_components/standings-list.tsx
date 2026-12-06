import type { Standing } from "../../../lib/game/standings";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";
import type { Tone } from "./screen";

const MAX_PER_ROUND = 500;
export const STANDINGS_ROW_DELAY_MS = 50;

/** 1~3위 순위 숫자 색(금·은·동). 밝은·어두운 바탕 모두에서 읽히는 진한 금속색. */
const MEDAL: Record<number, string> = {
  1: "text-[#b8862b]",
  2: "text-[#7d869c]",
  3: "text-[#a8653a]",
};

function isTied(standing: Standing, standings: Standing[]): boolean {
  return standings.filter(({ rank }) => rank === standing.rank).length > 1;
}

/** computeStandings 결과를 받은 순서 그대로 보여 준다(다시 정렬하지 않는다). */
export function StandingsList({
  standings,
  roundCount,
  tone = "light",
}: {
  standings: Standing[];
  roundCount: number;
  tone?: Tone;
}) {
  const dark = tone === "dark";
  const maxTotal = roundCount * MAX_PER_ROUND;
  return (
    <ol className="flex flex-col gap-1.5">
      {standings.map((standing, index) => {
        const { participant, roundTotals, total, rank } = standing;
        const roundScore = roundTotals[roundTotals.length - 1] ?? 0;
        const tied = isTied(standing, standings);
        // 선 없이 면 색으로만 구분한다. 플레이어 행은 장미색 면.
        const rowStyle = participant.isPlayer
          ? dark
            ? "bg-rose/20"
            : "bg-rose-soft shadow-[0_10px_22px_-16px_rgba(183,54,81,0.6)]"
          : dark
            ? "bg-white/[0.06]"
            : "bg-paper shadow-[0_10px_22px_-18px_rgba(42,36,64,0.35)]";
        return (
          <li
            key={participant.participantId}
            className={`flex animate-rise-in items-center gap-3 rounded-[1.25rem] px-3 py-2 ${rowStyle}`}
            style={{ animationDelay: `${index * STANDINGS_ROW_DELAY_MS}ms` }}
          >
            <div className="flex w-11 shrink-0 flex-col items-center leading-none">
              <span className="sr-only">{tied ? `공동 ${rank}위` : `${rank}위`}</span>
              <span className={`ui-numeral text-[1.65rem] ${MEDAL[rank] ?? (dark ? "text-cream/70" : "text-ink/60")}`} aria-hidden>
                {rank}
              </span>
              <span className={`mt-0.5 text-[0.6rem] ${dark ? "text-cream/55" : "text-ink-soft"}`} aria-hidden>
                {tied ? "공동" : "위"}
              </span>
            </div>
            <ParticipantAvatar participant={participant} size="md" className="h-10 w-10 text-lg" />
            <div className="min-w-0 flex-1">
              <ParticipantName participant={participant} className="block truncate font-display text-[1.05rem]" />
              <span className={`text-[0.7rem] ${dark ? "text-cream/55" : "text-ink-soft"}`}>
                이번 라운드 <span className="ui-numeral text-[0.8rem]">+{roundScore}</span>
              </span>
            </div>
            <div className="w-[5.2rem] shrink-0 text-right">
              <div>
                <span className="ui-numeral text-xl">{total}</span>
                <span className={`ui-numeral text-[0.7rem] ${dark ? "text-cream/40" : "text-ink/40"}`}>/{maxTotal}</span>
              </div>
              <div className={`ui-track mt-1 ${dark ? "bg-white/10 [&>span]:bg-gold" : "ui-track-rose"}`}>
                <span style={{ width: `${(total / maxTotal) * 100}%` }} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
