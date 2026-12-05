import type { Standing } from "../../../lib/game/standings";
import { ParticipantAvatar, ParticipantName } from "./participant-avatar";

const MAX_PER_ROUND = 500;

const RANK_STYLES: Record<number, string> = {
  // 밝은 메달색 위에는 진한 글자를 써서 대비를 확보한다.
  1: "bg-butter-deep text-[#5a3d00]",
  2: "bg-[#c9d0e2] text-[#2f3a55]",
  3: "bg-[#f0bb96] text-[#5c2c0c]",
};

function rankLabel(standing: Standing, standings: Standing[]): string {
  const tied = standings.filter(({ rank }) => rank === standing.rank).length > 1;
  return tied ? `공동 ${standing.rank}위` : `${standing.rank}위`;
}

/** computeStandings 결과를 받은 순서 그대로 보여 준다(다시 정렬하지 않는다). */
export function StandingsList({ standings, roundCount }: { standings: Standing[]; roundCount: number }) {
  const maxTotal = roundCount * MAX_PER_ROUND;
  return (
    <ol className="flex flex-col gap-2">
      {standings.map((standing, index) => {
        const { participant, roundTotals, total, rank } = standing;
        const roundScore = roundTotals[roundTotals.length - 1] ?? 0;
        return (
          <li
            key={participant.participantId}
            className={`flex animate-rise-in items-center gap-2 rounded-[1.3rem] border-[3px] bg-white px-2 py-1.5 ${
              participant.isPlayer ? "border-blush shadow-[0_4px_0_#fbd3e5]" : "border-lav-100 shadow-[0_4px_0_var(--color-lav-100)]"
            }`}
            style={{ animationDelay: `${index * 0.06}s` }}
          >
            <span
              className={`w-[3.9rem] shrink-0 rounded-full py-1 text-center text-xs ${RANK_STYLES[rank] ?? "bg-lav-100 text-lav-600"}`}
            >
              {rankLabel(standing, standings)}
            </span>
            <ParticipantAvatar participant={participant} size="md" className="h-10 w-10 text-xl" />
            <div className="min-w-0 flex-1">
              <ParticipantName participant={participant} className="block truncate text-base" />
              <span className="text-[11px] text-foreground/55">이번 라운드 +{roundScore}</span>
            </div>
            <div className="w-[5.5rem] shrink-0">
              <div className="text-right tabular-nums">
                <span className="text-lg text-ink">{total}</span>
                <span className="text-[10px] text-foreground/45">/{maxTotal}</span>
              </div>
              <div className="pt-track mt-0.5 h-1.5">
                <span style={{ width: `${(total / maxTotal) * 100}%` }} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
