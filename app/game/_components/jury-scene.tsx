import type { CSSProperties } from "react";
import type { Review } from "../../../lib/judge/api-types";
import { JUDGE_IDS, JUDGE_LABELS, type JudgeId } from "../../../lib/judge/judges";
import { JUDGE_COLORS, JUDGE_SKIN, JudgeFigure } from "./judge-avatar";

/*
 * 심사석 장면(CSS 3D). 긴 책상이 왼쪽 앞에서 오른쪽 뒤로 비스듬히 놓이고,
 * 심사위원 5명은 책상 뒤 의자에 앉아 카메라를 바라본다. 점수가 공개되면 손잡이 달린 팻말을 머리 위로 든다.
 *
 * 자리 한 칸의 SVG 좌표는 66×172. 의자 등받이 → 팻말과 팔 → 캐릭터 순서로 그려서
 * 팻말이 머리 뒤로 지나가며 올라가고, 다 올라가면 머리 위에 보인다.
 */
const CELL_W = 66;
const CELL_H = 172;
/** 캐릭터(100×100 그림)를 74px로 줄여 칸 아래쪽에 앉힌다. */
const FIGURE_TRANSFORM = "translate(-6 96) scale(0.74)";
/** 내린 팻말은 투명하게 책상 아래쪽에 두었다가 공개 때 위로 솟아오르며 나타난다. */
const LOWERED_OFFSET = 70;
/** 들어 올린 팻말의 높이와 기울기를 심사위원마다 조금씩 다르게 해 손으로 든 느낌을 낸다. */
const RAISED_POSE: Record<JudgeId, { y: number; tilt: number }> = {
  theme: { y: 4, tilt: -6 },
  artist: { y: -2, tilt: 5 },
  design: { y: 7, tilt: -3 },
  story: { y: 0, tilt: 7 },
  impact: { y: 9, tilt: -5 },
};

/** 흰 팻말 위 글자용 진한 색(심사위원 색은 테두리·장식에만 쓴다). 흰 바탕 대비 4.5:1 이상. */
const JUDGE_INK: Record<JudgeId, string> = {
  theme: "#3f4fb8",
  artist: "#b8326f",
  design: "#1a7558",
  story: "#6443b0",
  impact: "#9a5a06",
};

/** 심사위원 유형 영문 부제(명패용) */
const JUDGE_TITLES: Record<JudgeId, string> = {
  theme: "Classic",
  artist: "Artist",
  design: "Designer",
  story: "Storyteller",
  impact: "Icon",
};

function Chair() {
  return (
    <g>
      <path d="M6 172 V96 Q6 64 33 64 Q60 64 60 96 V172 Z" fill="url(#chairVelvet)" stroke="#c9a35c" strokeWidth="1.6" />
      <path d="M12 172 V98 Q12 71 33 71 Q54 71 54 98 V172" fill="none" stroke="#000" strokeOpacity="0.18" strokeWidth="1" />
      {[[24, 84], [42, 84], [33, 94], [21, 104], [45, 104]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill="#e0c07e" opacity="0.8" />
      ))}
    </g>
  );
}

function SignArm({ judgeId, review, revealed }: { judgeId: JudgeId; review: Review; revealed: boolean }) {
  const color = JUDGE_COLORS[judgeId];
  const ink = JUDGE_INK[judgeId];
  const pose = RAISED_POSE[judgeId];
  const style: CSSProperties = {
    transformBox: "view-box",
    // 손 위치를 축으로 기울인다.
    transformOrigin: "52px 108px",
    transform: revealed ? `translateY(${pose.y}px) rotate(${pose.tilt}deg)` : `translateY(${LOWERED_OFFSET}px) rotate(0deg)`,
    opacity: revealed ? 1 : 0,
  };
  return (
    <g className="sign-arm" style={style}>
      {/* 팔: 손에서 어깨 쪽으로 머리 옆을 지나 내려온다 */}
      <path d="M53 110 Q61 130 48 152" fill="none" stroke={JUDGE_SKIN} strokeWidth="6.5" strokeLinecap="round" />
      {/* 손잡이 */}
      <rect x="50.5" y="88" width="3.4" height="20" rx="1.4" fill="#c9a35c" />
      {/* 팻말: 크림색 카드 + 금색 테 */}
      <g>
        <rect x="11" y="47" width="54" height="44" rx="7" fill="#000" opacity="0.3" transform="translate(0 3)" />
        <rect x="11" y="47" width="54" height="44" rx="7" fill="#fffdfa" stroke="#c9a35c" strokeWidth="1.6" />
        <rect x="14" y="50" width="48" height="38" rx="5" fill="none" stroke={color} strokeWidth="1" strokeOpacity="0.55" />
        <text
          x="38"
          y="74.5"
          textAnchor="middle"
          fontSize="23"
          fontStyle="italic"
          fill={ink}
          style={{ fontFamily: "var(--font-latin)", fontVariantNumeric: "tabular-nums lining-nums" }}
        >
          {revealed ? review.score : ""}
        </text>
        <text
          x="38"
          y="85.5"
          textAnchor="middle"
          fontSize="8"
          fill="#4f4566"
          style={{ fontFamily: "var(--font-latin)", fontVariantNumeric: "tabular-nums lining-nums" }}
        >
          {revealed ? `${review.commonScore} + ${review.individualScore}` : ""}
        </text>
      </g>
      {/* 손: 손잡이를 감싸 쥔다 */}
      <circle cx="52.2" cy="108" r="5.2" fill={JUDGE_SKIN} />
    </g>
  );
}

export function JuryScene({ reviews, revealed }: { reviews: Review[]; revealed: ReadonlySet<JudgeId> }) {
  const byJudge = new Map(reviews.map((review) => [review.judgeId, review]));
  return (
    <div className="jury-scene h-full w-full">
      <svg width="0" height="0" className="absolute" aria-hidden>
        <defs>
          <linearGradient id="chairVelvet" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#5e0f22" />
            <stop offset="0.5" stopColor="#962140" />
            <stop offset="1" stopColor="#5e0f22" />
          </linearGradient>
        </defs>
      </svg>

      <p className="ui-label absolute left-0 right-0 top-[3.2cqh] z-10 text-center text-gold">The Jury</p>

      {/* 천장 조명 */}
      {[18, 50, 82].map((left) => (
        <div
          key={left}
          aria-hidden
          className="pointer-events-none absolute top-0 z-0 h-[78cqh] w-[34cqw] -translate-x-1/2 mix-blend-screen"
          style={{
            left: `${left}%`,
            clipPath: "polygon(44% 0, 56% 0, 100% 100%, 0 100%)",
            background: "linear-gradient(180deg, rgba(255,240,215,0.2), rgba(255,240,215,0.02) 90%)",
          }}
        />
      ))}

      <div className="jury-rig">
        <ul className="jury-seats">
          {JUDGE_IDS.map((judgeId) => {
            const review = byJudge.get(judgeId);
            if (!review) return null;
            const isRevealed = revealed.has(judgeId);
            return (
              <li key={judgeId} className="jury-seat" style={{ aspectRatio: `${CELL_W} / ${CELL_H}` }}>
                <svg viewBox={`0 0 ${CELL_W} ${CELL_H}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
                  <Chair />
                  <SignArm judgeId={judgeId} review={review} revealed={isRevealed} />
                  <g transform={FIGURE_TRANSFORM}>
                    <JudgeFigure judgeId={judgeId} />
                  </g>
                </svg>
                <span className="sr-only">
                  {JUDGE_LABELS[judgeId]}{" "}
                  {isRevealed
                    ? `${review.score}점 (공통 ${review.commonScore} + 개별 ${review.individualScore})`
                    : "점수 공개 전"}
                </span>
              </li>
            );
          })}
        </ul>

        <div className="desk-top" aria-hidden />
        <div className="desk-front" aria-hidden>
          {JUDGE_IDS.map((judgeId) => (
            <div key={judgeId} className="desk-panel">
              <span className="flex flex-col items-center rounded-[0.6cqw] bg-gradient-to-b from-[#f3e2b8] to-[#c9a35c] px-[1cqw] py-[0.6cqw] text-center leading-none text-[#3a2410] shadow-[0_0.4cqw_0.8cqw_rgba(0,0,0,0.35)]">
                <span className="whitespace-nowrap font-display text-[2.3cqw] font-bold">{JUDGE_LABELS[judgeId]}</span>
                <span className="mt-[0.4cqw] font-latin text-[1.7cqw] italic opacity-75">{JUDGE_TITLES[judgeId]}</span>
              </span>
            </div>
          ))}
        </div>
        <div className="desk-end" aria-hidden />
      </div>
    </div>
  );
}
