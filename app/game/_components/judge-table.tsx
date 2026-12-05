import type { CSSProperties } from "react";
import type { Review } from "../../../lib/judge/api-types";
import { JUDGE_IDS, JUDGE_LABELS, type JudgeId } from "../../../lib/judge/judges";
import { JUDGE_COLORS, JUDGE_SKIN, JudgeFigure } from "./judge-avatar";

/*
 * 심사석 한 칸의 좌표(66×172). 캐릭터는 아래쪽에 앉아 있고, 팻말은 오른손으로 손잡이를 잡고 든다.
 * 공개 전에는 팻말과 팔을 테이블 아래로 내려 두고, 공개되면 머리 위로 쑥 들어 올린다.
 * 팻말·팔은 캐릭터보다 먼저 그려서 캐릭터 뒤로 지나가게 한다.
 */
const CELL_W = 66;
const CELL_H = 172;
/** 캐릭터(100×100 그림)를 74px로 줄여 칸 아래쪽에 앉힌다. */
const FIGURE_TRANSFORM = "translate(-6 96) scale(0.74)";
/** 내린 팻말이 테이블(칸 아래 약 18) 뒤로 완전히 숨는 거리 */
const LOWERED_OFFSET = 112;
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

function SignArm({ judgeId, review, revealed }: { judgeId: JudgeId; review: Review; revealed: boolean }) {
  const color = JUDGE_COLORS[judgeId];
  const pose = RAISED_POSE[judgeId];
  const ink = JUDGE_INK[judgeId];
  const style: CSSProperties = {
    transformBox: "view-box",
    // 손 위치를 축으로 기울인다.
    transformOrigin: "52px 108px",
    transform: revealed ? `translateY(${pose.y}px) rotate(${pose.tilt}deg)` : `translateY(${LOWERED_OFFSET}px) rotate(0deg)`,
    // 좁은 화면에서는 테이블 윗면이 낮아져 내린 팻말 끝이 보일 수 있으므로, 공개 전에는 투명하게 둔다.
    opacity: revealed ? 1 : 0,
  };
  return (
    <g className="sign-arm" style={style}>
      {/* 팔: 손에서 어깨 쪽으로 머리 옆을 지나 내려온다 */}
      <path d="M53 110 Q61 130 48 152" fill="none" stroke={JUDGE_SKIN} strokeWidth="6.5" strokeLinecap="round" />
      <path d="M53 110 Q61 130 48 152" fill="none" stroke="#f3c6ad" strokeWidth="1" strokeLinecap="round" opacity="0.6" />
      {/* 손잡이 */}
      <rect x="50.5" y="88" width="3.4" height="20" rx="1.4" fill="#d9b98a" />
      {/* 팻말 */}
      <g>
        <rect x="11" y="47" width="54" height="44" rx="8" fill={color} opacity="0.35" transform="translate(0 2.5)" />
        <rect x="11" y="47" width="54" height="44" rx="8" fill="#fff" stroke={color} strokeWidth="2.6" />
        <rect x="15" y="50.5" width="46" height="5" rx="2.5" fill={color} opacity="0.12" />
        <text
          x="38"
          y="75"
          textAnchor="middle"
          fontSize="22"
          fill={ink}
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {revealed ? review.score : ""}
        </text>
        <rect x="16" y="78.5" width="44" height="10.5" rx="5.25" fill="#f4effd" />
        <text x="38" y="86.6" textAnchor="middle" fontSize="8.5" fill="#4f4566" style={{ fontVariantNumeric: "tabular-nums" }}>
          {revealed ? `${review.commonScore} + ${review.individualScore}` : ""}
        </text>
        <path d="M62 44 Q62.6 46.4 65 47 Q62.6 47.6 62 50 Q61.4 47.6 59 47 Q61.4 46.4 62 44 Z" fill="#f7c94b" />
      </g>
      {/* 손: 손잡이를 감싸 쥔다 */}
      <circle cx="52.2" cy="108" r="5.2" fill={JUDGE_SKIN} />
      <path d="M48.5 106.5 Q52 104.5 55.8 106.5" fill="none" stroke="#f3c6ad" strokeWidth="1" strokeLinecap="round" />
    </g>
  );
}

/** 2.5D 무대: 커튼 벽과 조명 기둥 앞, 입체 테이블 뒤에 심사위원 5명이 앉아 팻말을 든다. */
export function JudgeTable({ reviews, revealed }: { reviews: Review[]; revealed: ReadonlySet<JudgeId> }) {
  const byJudge = new Map(reviews.map((review) => [review.judgeId, review]));
  return (
    <div className="stage3d">
      <div className="stage-valance" aria-hidden />
      <div className="stage-pillar left-1" aria-hidden />
      <div className="stage-pillar right-1" aria-hidden />
      <div className="stage-spot" aria-hidden />

      <ul className="relative grid grid-cols-5 gap-0.5 px-4 pt-3">
        {JUDGE_IDS.map((judgeId) => {
          const review = byJudge.get(judgeId);
          if (!review) return null;
          const isRevealed = revealed.has(judgeId);
          return (
            <li key={judgeId} className="relative" style={{ aspectRatio: `${CELL_W} / ${CELL_H}` }}>
              <svg viewBox={`0 0 ${CELL_W} ${CELL_H}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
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

      {/* 입체 테이블: 원근이 들어간 윗면 + 칸이 나뉜 앞면 */}
      <div className="relative z-20 -mt-[18px]">
        <div className="desk3d-top" aria-hidden />
        <div className="desk3d-front grid grid-cols-5 gap-1">
          {JUDGE_IDS.map((judgeId) => (
            <div key={judgeId} className="desk3d-panel flex items-center justify-center">
              <span
                className="whitespace-nowrap rounded-full bg-white px-1 py-0.5 text-center text-[clamp(7.5px,2.4vw,9.5px)] leading-tight shadow-[0_2px_0_rgba(0,0,0,0.08)]"
                style={{ color: JUDGE_INK[judgeId] }}
              >
                {JUDGE_LABELS[judgeId]}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="stage-floor" aria-hidden />
    </div>
  );
}
