import type { CSSProperties } from "react";
import { CURTAIN_BOTTOM, DRAPES_VIEW_H as VIEW_H, DRAPES_VIEW_W as VIEW_W } from "../../../lib/game/drapes";
import type { Review } from "../../../lib/judge/api-types";
import { JUDGE_IDS, JUDGE_LABELS, type JudgeId } from "../../../lib/judge/judges";
import { JUDGE_COLORS, JUDGE_SKIN, JudgeFigure } from "./judge-avatar";
import { CurtainBackdrop } from "./show-drapes";

/*
 * 심사석 장면. 하나의 카메라로 3D 좌표를 투영해 책상·심사위원·팻말을 모두 같은 원근으로 그린다.
 * 책상은 아무 표시(칸·명패) 없는 버건디 테이블이다.
 *
 * - 카메라는 기울이지 않고 정면(-z)을 본다. 그래서 세로선은 세로로 남고, 비스듬히 놓인 책상의 가로선만
 *   지평선 위의 소실점으로 모인다(2점 투시).
 * - 화면에서 책상은 오른쪽 앞에서 왼쪽 뒤로 놓이고, 앞면과 심사위원·팻말은 왼쪽 아래(화면 밖 참가자 자리)를 향한다.
 * - 3D 투영은 오른쪽 아래를 향하는 좌표로 계산하고 그릴 때 좌우를 반전한다.
 *
 * 좌표 단위는 미터, y가 위, z가 카메라 쪽이다. 화면 좌표는 런웨이와 같은 400×540.
 */
type Vec3 = readonly [number, number, number];
type Vec2 = readonly [number, number];

const CAMERA_Y = 2.5;
const FOCAL = 700;
const HORIZON = 200;
/** 심사석은 3D 좌표에서 오른쪽 아래를 보도록 계산하고, 그릴 때 좌우를 뒤집어 왼쪽 아래를 보게 한다. */
const MIRROR = `translate(${VIEW_W} 0) scale(-1 1)`;

function project([x, y, z]: Vec3): Vec2 {
  const depth = -z;
  return [VIEW_W / 2 + (FOCAL * x) / depth, HORIZON + (FOCAL * (CAMERA_Y - y)) / depth];
}

function round(n: number): string {
  return n.toFixed(2);
}

function points(list: Vec3[]): string {
  return list.map((p) => project(p).map(round).join(",")).join(" ");
}

const DESK_ANGLE = (46 * Math.PI) / 180;
const DESK = { x: 0.8, z: -8.2, length: 4.8, depth: 0.85, height: 0.82 };
/** 책상 길이 방향(반전 전에는 오른쪽으로 갈수록 멀어진다) */
const ALONG: Vec3 = [Math.cos(DESK_ANGLE), 0, -Math.sin(DESK_ANGLE)];
/** 책상 앞면이 향하는 방향(반전 전 오른쪽 아래, 카메라 쪽) */
const FRONT: Vec3 = [Math.sin(DESK_ANGLE), 0, Math.cos(DESK_ANGLE)];

/** 책상 기준 좌표(u: 길이, w: 앞(+)/뒤(−), y: 높이)를 세계 좌표로 */
function deskPoint(u: number, w: number, y: number): Vec3 {
  return [DESK.x + u * ALONG[0] + w * FRONT[0], y, DESK.z + u * ALONG[2] + w * FRONT[2]];
}

const HALF = DESK.length / 2;
const DESK_FRONT = points([deskPoint(-HALF, 0, 0), deskPoint(HALF, 0, 0), deskPoint(HALF, 0, DESK.height), deskPoint(-HALF, 0, DESK.height)]);
const DESK_TOP = points([
  deskPoint(-HALF, 0.04, DESK.height),
  deskPoint(HALF, 0.04, DESK.height),
  deskPoint(HALF, -DESK.depth, DESK.height),
  deskPoint(-HALF, -DESK.depth, DESK.height),
]);
const DESK_TRIM = points([
  deskPoint(-HALF, 0.04, DESK.height - 0.07),
  deskPoint(HALF, 0.04, DESK.height - 0.07),
  deskPoint(HALF, 0.04, DESK.height),
  deskPoint(-HALF, 0.04, DESK.height),
]);
const DESK_BASE = points([deskPoint(-HALF, 0, 0), deskPoint(HALF, 0, 0), deskPoint(HALF, 0, 0.07), deskPoint(-HALF, 0, 0.07)]);
/** 반전 전 카메라가 책상 왼쪽 앞에 있어 보이는 가까운 끝면. */
const DESK_END = points([
  deskPoint(-HALF, 0.04, 0),
  deskPoint(-HALF, -DESK.depth, 0),
  deskPoint(-HALF, -DESK.depth, DESK.height),
  deskPoint(-HALF, 0.04, DESK.height),
]);
const DESK_SHADOW = points([
  deskPoint(-HALF - 0.15, 0.35, 0),
  deskPoint(HALF + 0.2, 0.35, 0),
  deskPoint(HALF + 0.2, -DESK.depth - 0.9, 0),
  deskPoint(-HALF - 0.15, -DESK.depth - 0.9, 0),
]);

const SLOT = DESK.length / JUDGE_IDS.length;

/*
 * 심사위원 자리 한 칸(SVG 66×172): 의자 등받이 → 팻말과 팔 → 캐릭터 순서로 그려,
 * 팻말이 머리 뒤에서 솟아올라 머리 위에 보인다. 칸 아래 끝을 책상 뒤 SEAT_BASE 높이에 맞춘다.
 */
export const CELL_W = 66;
export const CELL_H = 172;
/** 칸 1단위 = CELL_UNIT 미터 */
const CELL_UNIT = 0.014;
const SEAT_BASE = 0.6;
const SEAT_BEHIND = DESK.depth + 0.3;
/** 캐릭터(100×100 그림)를 74단위로 줄여 칸 아래쪽에 앉힌다. */
const FIGURE_TRANSFORM = "translate(-6 96) scale(0.74)";
/** 반전 전 팻말은 책상과 같은 오른쪽 아래를 향한다. 더 돌리면 먼 자리 팻말이 좁아져 점수가 읽기 어렵다. */
const SIGN_ANGLE = (46 * Math.PI) / 180;
const SIGN_AXIS: Vec3 = [Math.cos(SIGN_ANGLE), 0, -Math.sin(SIGN_ANGLE)];
/** 손(팻말 손잡이 아래) 위치. 팻말은 이 점을 축으로 기울이고 돌린다. */
export const HAND: Vec2 = [52, 108];

export const SEATS = JUDGE_IDS.map((judgeId, index) => {
  const base = deskPoint(-HALF + SLOT * (index + 0.5), -SEAT_BEHIND, SEAT_BASE);
  const [x, y] = project(base);
  const depth = -base[2];
  const scale = (FOCAL * CELL_UNIT) / depth;
  // 반전 전 팻말 면이 오른쪽 아래를 향하는 기울기(세로 1 기준). 카메라가 기울지 않아 세로 성분은 그대로다.
  const signCenter: Vec3 = [base[0], SEAT_BASE + (CELL_H - 69) * CELL_UNIT, base[2]];
  const o = project(signCenter);
  const ex = project([signCenter[0] + SIGN_AXIS[0] * 0.1, signCenter[1], signCenter[2] + SIGN_AXIS[2] * 0.1]);
  const ey = project([signCenter[0], signCenter[1] - 0.1, signCenter[2]]);
  const vertical = ey[1] - o[1];
  const signFacing = [Number(round((ex[0] - o[0]) / vertical)), Number(round((ex[1] - o[1]) / vertical))] as const;
  return { judgeId, x, y, depth, scale, signFacing };
});
/** 먼 자리부터 그려 가까운 심사위원이 앞에 오게 한다. */
const SEATS_BACK_TO_FRONT = [...SEATS].sort((a, b) => b.depth - a.depth);

/** 내린 팻말은 투명하게 책상 아래쪽에 두었다가 공개 때 위로 솟아오르며 나타난다. */
export const LOWERED_OFFSET = 70;
/** 들어 올린 팻말의 높이와 기울기를 심사위원마다 조금씩 다르게 해 손으로 든 느낌을 낸다. */
export const RAISED_POSE: Record<JudgeId, { y: number; tilt: number }> = {
  theme: { y: 4, tilt: 5 },
  artist: { y: -2, tilt: 9 },
  design: { y: 7, tilt: 3 },
  story: { y: 0, tilt: 8 },
  impact: { y: 9, tilt: 4 },
};
export const SIGN_CARD = { x: 11, y: 47, width: 54, height: 44, rx: 7 };
export const SIGN_CARD_STROKE = 1.6;
export const SIGN_CARD_SHADOW_OFFSET = 3;

/** 크림색 팻말 위 점수 글자색(심사위원 색은 테두리에만 쓴다). 바탕 대비 4.5:1 이상. */
const JUDGE_INK: Record<JudgeId, string> = {
  theme: "#3f4fb8",
  artist: "#b8326f",
  design: "#1a7558",
  story: "#6443b0",
  impact: "#9a5a06",
};

function Chair() {
  // 의자도 심사위원과 함께 왼쪽으로 돌아 보이도록 폭을 조금 좁힌다.
  return (
    <g transform="translate(33 0) scale(0.88 1) translate(-33 0)">
      <path d="M6 172 V96 Q6 64 33 64 Q60 64 60 96 V172 Z" fill="url(#juryChairVelvet)" stroke="#c9a35c" strokeWidth="1.6" />
      <path d="M12 172 V98 Q12 71 33 71 Q54 71 54 98 V172" fill="none" stroke="#000" strokeOpacity="0.18" strokeWidth="1" />
      {[[24, 84], [42, 84], [33, 94], [21, 104], [45, 104]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill="#e0c07e" opacity="0.8" />
      ))}
    </g>
  );
}

function SignArm({ judgeId, review, revealed, facing }: { judgeId: JudgeId; review: Review; revealed: boolean; facing: Vec2 }) {
  const pose = RAISED_POSE[judgeId];
  const [handX, handY] = HAND;
  const style: CSSProperties = {
    transformBox: "view-box",
    transformOrigin: `${handX}px ${handY}px`,
    transform: revealed ? `translateY(${pose.y}px) rotate(${pose.tilt}deg)` : `translateY(${LOWERED_OFFSET}px) rotate(0deg)`,
    opacity: revealed ? 1 : 0,
  };
  return (
    <g className="sign-arm" style={style}>
      {/* 팔: 손에서 어깨 쪽으로 내려온다 */}
      <path d="M53 110 Q61 130 48 152" fill="none" stroke={JUDGE_SKIN} strokeWidth="6.5" strokeLinecap="round" />
      <rect x="50.5" y="88" width="3.4" height="20" rx="1.4" fill="#c9a35c" />
      {/* 팻말: 장면을 반전하면 왼쪽 아래(참가자 쪽)를 향하는 크림색 카드 */}
      <g transform={`translate(${handX} ${handY}) matrix(${facing[0]} ${facing[1]} 0 1 0 0) translate(${-handX} ${-handY})`}>
        <rect {...SIGN_CARD} fill="#000" opacity="0.3" transform={`translate(0 ${SIGN_CARD_SHADOW_OFFSET})`} />
        <rect {...SIGN_CARD} fill="#fffdfa" stroke="#c9a35c" strokeWidth={SIGN_CARD_STROKE} />
        <rect x="14" y="50" width="48" height="38" rx="5" fill="none" stroke={JUDGE_COLORS[judgeId]} strokeWidth="1" strokeOpacity="0.55" />
        {/* 카드 가운데(x=38)를 기준으로 점수 글자를 다시 뒤집어 바르게 읽히게 한다. */}
        <text
          x="38"
          y="79"
          textAnchor="middle"
          transform="translate(76 0) scale(-1 1)"
          fontSize="26"
          fontWeight="900"
          fill={JUDGE_INK[judgeId]}
          style={{ fontFamily: "var(--font-latin)", fontVariantNumeric: "tabular-nums lining-nums" }}
        >
          {revealed ? review.score : ""}
        </text>
      </g>
      <circle cx="52.2" cy="108" r="5.2" fill={JUDGE_SKIN} />
    </g>
  );
}

/** 런웨이와 같은 높이에서 커튼이 바닥에 닿도록 뒷벽 깊이를 정한다. */
const WALL_DEPTH = (FOCAL * CAMERA_Y) / (CURTAIN_BOTTOM - HORIZON);
export const WALL_BOTTOM = project([0, 0, -WALL_DEPTH])[1];
/** 바닥의 판자 줄: 방이 화면과 나란해 가운데 소실점으로 모인다. */
const FLOOR_LINES = Array.from({ length: 11 }, (_, index) => -500 + index * 140);
/** 바닥 줄의 벽 쪽 끝: 화면 아래 끝(x)과 카메라 소실점(VIEW_W/2, HORIZON)을 잇는 직선 위에 둔다. */
const FLOOR_LINE_SPREAD = (WALL_BOTTOM - HORIZON) / (VIEW_H - HORIZON);
/** 천장 조명: 심사위원 머리 위로 떨어지는 빛기둥 */
const BEAMS = SEATS.map(({ judgeId, x, y, scale }) => ({ judgeId, x, head: y - 70 * scale }));
/** 참가자 자리의 조명은 오른쪽 아래로 투영한 뒤 반전해 왼쪽 아래 바닥에 비춘다. */
const STAGE_POOL = project([2.4, 0, -7]);

export function JuryScene({ reviews, revealed, curtainPhase }: {
  reviews: Review[];
  revealed: ReadonlySet<JudgeId>;
  curtainPhase: number;
}) {
  const byJudge = new Map(reviews.map((review) => [review.judgeId, review]));
  return (
    <div className="jury-frame h-full w-full">
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <linearGradient id="juryChairVelvet" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#5e0f22" />
            <stop offset="0.5" stopColor="#962140" />
            <stop offset="1" stopColor="#5e0f22" />
          </linearGradient>
          <linearGradient id="juryFloor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0f0d1d" />
            <stop offset="1" stopColor="#07060f" />
          </linearGradient>
          <radialGradient id="juryPool">
            <stop offset="0" stopColor="#fff1d6" stopOpacity="0.32" />
            <stop offset="0.6" stopColor="#ff9fb3" stopOpacity="0.08" />
            <stop offset="1" stopColor="#ff9fb3" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="juryBeam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff0d7" stopOpacity="0.2" />
            <stop offset="1" stopColor="#fff0d7" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="juryDeskFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#82203a" />
            <stop offset="1" stopColor="#4d0e1e" />
          </linearGradient>
          <linearGradient id="juryDeskTop" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#fbf4e8" />
            <stop offset="1" stopColor="#d6c6ad" />
          </linearGradient>
          <filter id="juryBlur" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>

        <CurtainBackdrop bottom={WALL_BOTTOM} phase={curtainPhase} />

        {/* 바닥 */}
        <rect y={WALL_BOTTOM} width={VIEW_W} height={VIEW_H - WALL_BOTTOM} fill="url(#juryFloor)" />
        {FLOOR_LINES.map((x) => (
          <line key={x} x1={round(VIEW_W / 2 + (x - VIEW_W / 2) * FLOOR_LINE_SPREAD)} y1={WALL_BOTTOM} x2={x} y2={VIEW_H} stroke="#fff" strokeOpacity="0.04" />
        ))}

        <g transform={MIRROR}>
          <ellipse cx={STAGE_POOL[0]} cy={STAGE_POOL[1]} rx="150" ry="46" fill="url(#juryPool)" />

          {/* 천장 조명 */}
          {BEAMS.map(({ judgeId, x, head }) => (
            <polygon key={judgeId} points={`${x - 5},0 ${x + 5},0 ${x + 30},${head + 30} ${x - 30},${head + 30}`} fill="url(#juryBeam)" style={{ mixBlendMode: "screen" }} />
          ))}

          <polygon points={DESK_SHADOW} fill="#000" opacity="0.55" filter="url(#juryBlur)" />

          {/* 심사위원: 의자 → 팻말 → 캐릭터. 먼 자리부터 */}
          {SEATS_BACK_TO_FRONT.map(({ judgeId, x, y, scale, signFacing }) => {
            const review = byJudge.get(judgeId);
            if (!review) return null;
            return (
              <svg
                key={judgeId}
                x={x - (CELL_W / 2) * scale}
                y={y - CELL_H * scale}
                width={CELL_W * scale}
                height={CELL_H * scale}
                viewBox={`0 0 ${CELL_W} ${CELL_H}`}
                overflow="visible"
              >
                <Chair />
                <SignArm judgeId={judgeId} review={review} revealed={revealed.has(judgeId)} facing={signFacing} />
                <g transform={FIGURE_TRANSFORM}>
                  <JudgeFigure judgeId={judgeId} facing="right" />
                </g>
              </svg>
            );
          })}

          {/* 책상 */}
          <polygon points={DESK_TOP} fill="url(#juryDeskTop)" />
          <polygon points={DESK_END} fill="#3e0b18" />
          <polygon points={DESK_FRONT} fill="url(#juryDeskFront)" />
          <polygon points={DESK_BASE} fill="#000" opacity="0.3" />
          <polygon points={DESK_TRIM} fill="#c9a35c" />
        </g>
      </svg>

      <p className="ui-label absolute left-0 right-0 top-[12%] text-center text-gold">The Jury</p>

      <ul className="sr-only">
        {JUDGE_IDS.map((judgeId) => {
          const review = byJudge.get(judgeId);
          if (!review) return null;
          return (
            <li key={judgeId}>
              {JUDGE_LABELS[judgeId]} {revealed.has(judgeId) ? `${review.score}점` : "점수 공개 전"}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
