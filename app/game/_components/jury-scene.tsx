"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CURTAIN_BOTTOM, DRAPES_VIEW_H as VIEW_H, DRAPES_VIEW_W as VIEW_W } from "../../../lib/game/drapes";
import type { Review } from "../../../lib/judge/api-types";
import { JUDGE_IDS, JUDGE_LABELS, type JudgeId } from "../../../lib/judge/judges";
import { JudgeCanvas } from "./judge-rig/judge-canvas";
import { CurtainBackdrop } from "./show-drapes";
import { AudienceRow, StageFloor } from "./stage-floor";
import { SuedeNapPattern } from "./suede-nap";

/*
 * 심사석 장면. 하나의 카메라로 3D 좌표를 투영해 책상·의자·심사위원·팻말을 모두 같은 원근으로 그린다.
 * 책상은 아무 표시(칸·명패) 없는 버건디 스웨이드 테이블이다(윗면은 크림색 스웨이드).
 *
 * - 카메라는 기울이지 않고 정면(-z)을 본다. 그래서 세로선은 세로로 남고, 비스듬히 놓인 책상의 가로선만
 *   지평선 위의 소실점으로 모인다(2점 투시).
 * - 화면에서 책상은 오른쪽 앞에서 왼쪽 뒤로 놓이고, 앞면과 심사위원·팻말은 왼쪽 아래(화면 밖 참가자 자리)를 향한다.
 * - 3D 투영은 오른쪽 아래를 향하는 좌표로 계산하고 그릴 때 좌우를 반전한다.
 * - 심사위원은 움직이는 그림(judge-rig, WebGL 캔버스)이라 SVG 안에 넣지 않고 세 층으로 겹친다:
 *   뒤 배경 SVG(커튼·바닥·조명·책상 그림자) → 자리마다 의자 SVG와 심사위원 캔버스(먼 자리부터) → 책상·관객석 SVG.
 *   세 층 모두 같은 400×540 좌표를 액자에 꽉 차게(slice) 맞춘다.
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
export const DESK_FRONT = points([deskPoint(-HALF, 0, 0), deskPoint(HALF, 0, 0), deskPoint(HALF, 0, DESK.height), deskPoint(-HALF, 0, DESK.height)]);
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
export const DESK_END = points([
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
 * 심사위원 자리 한 칸(의자 SVG 66×172). 칸 아래 끝을 책상 뒤 SEAT_BASE 높이에 맞춘다.
 * 심사위원 그림은 칸과 같은 배율로 의자 앞에 앉히고, 그림 아래 끝(손)이 책상 뒤 모서리에 살짝 걸치게 둔다.
 */
export const CELL_W = 66;
export const CELL_H = 172;
/** 칸 1단위 = CELL_UNIT 미터 */
const CELL_UNIT = 0.014;
const SEAT_BASE = 0.6;
const SEAT_BEHIND = DESK.depth + 0.3;
/** 심사위원 그림(정사각형) 한 변 길이(칸 단위). 얼굴 폭이 예전 그림과 비슷해지는 크기. */
export const FIGURE_UNITS = 104;
/** 그림 둘레 여백(그림 한 변 대비). 숨쉬기·기울기로 그림이 조금 커져도 캔버스 밖으로 잘리지 않게 한다. */
export const FIGURE_PAD = 0.06;
/** 반전 전 팻말은 책상과 같은 오른쪽 아래를 향한다. 더 돌리면 먼 자리 팻말이 좁아져 점수가 읽기 어렵다. */
const SIGN_ANGLE = (46 * Math.PI) / 180;
const SIGN_AXIS: Vec3 = [Math.cos(SIGN_ANGLE), 0, -Math.sin(SIGN_ANGLE)];

export const SEATS = JUDGE_IDS.map((judgeId, index) => {
  const u = -HALF + SLOT * (index + 0.5);
  const base = deskPoint(u, -SEAT_BEHIND, SEAT_BASE);
  const [projectedX, y] = project(base);
  // 장면을 좌우로 뒤집어 그리므로 화면 x도 뒤집는다.
  const x = VIEW_W - projectedX;
  const depth = -base[2];
  const scale = (FOCAL * CELL_UNIT) / depth;
  // 팻말 원근: 반전 전 팻말 면이 오른쪽 아래를 향하는 기울기(세로 1 기준). 반전하므로 기울기 부호를 바꾼다.
  const signCenter: Vec3 = [base[0], SEAT_BASE + (CELL_H - 69) * CELL_UNIT, base[2]];
  const o = project(signCenter);
  const ex = project([signCenter[0] + SIGN_AXIS[0] * 0.1, signCenter[1], signCenter[2] + SIGN_AXIS[2] * 0.1]);
  const ey = project([signCenter[0], signCenter[1] - 0.1, signCenter[2]]);
  const vertical = ey[1] - o[1];
  const skew = [(ex[0] - o[0]) / vertical, -(ex[1] - o[1]) / vertical] as const;
  // 심사위원 그림 캔버스(여백 포함 정사각형)의 위치와 크기
  const size = FIGURE_UNITS * scale;
  const backEdgeY = project(deskPoint(u, -DESK.depth, DESK.height))[1];
  const figure = {
    left: x - size * (0.5 + FIGURE_PAD),
    top: backEdgeY + size * 0.03 - size * (1 + FIGURE_PAD),
    size: size * (1 + 2 * FIGURE_PAD),
  };
  return { judgeId, x, y, depth, scale, skew, figure };
});
/** 먼 자리부터 그려 가까운 심사위원이 앞에 오게 한다. */
const SEATS_BACK_TO_FRONT = [...SEATS].sort((a, b) => b.depth - a.depth);

/** 심사위원 그림 좌표(0~1)를 장면 좌표로 옮긴다(팻말 위치 확인용). */
export function figureToScene(seat: (typeof SEATS)[number], [px, py]: readonly [number, number]): [number, number] {
  const { left, top, size } = seat.figure;
  const k = size / (1 + 2 * FIGURE_PAD);
  return [left + (px + FIGURE_PAD) * k, top + (py + FIGURE_PAD) * k];
}

function Chair({ napId }: { napId: string }) {
  const backrest = "M6 172 V96 Q6 64 33 64 Q60 64 60 96 V172 Z";
  // 의자도 심사위원과 함께 왼쪽으로 돌아 보이도록 폭을 조금 좁힌다.
  return (
    <g transform="translate(33 0) scale(0.88 1) translate(-33 0)">
      <path d={backrest} fill="url(#juryChairVelvet)" />
      <path d={backrest} fill={`url(#${napId})`} opacity="0.24" style={{ mixBlendMode: "soft-light" }} />
      <path d={backrest} fill="none" stroke="#c9a35c" strokeWidth="1.6" />
      <path d="M12 172 V98 Q12 71 33 71 Q54 71 54 98 V172" fill="none" stroke="#000" strokeOpacity="0.18" strokeWidth="1" />
      {[[24, 84], [42, 84], [33, 94], [21, 104], [45, 104]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill="#e0c07e" opacity="0.8" />
      ))}
    </g>
  );
}

/** 런웨이와 같은 높이에서 커튼이 바닥에 닿도록 뒷벽 깊이를 정한다. */
const WALL_DEPTH = (FOCAL * CAMERA_Y) / (CURTAIN_BOTTOM - HORIZON);
export const WALL_BOTTOM = project([0, 0, -WALL_DEPTH])[1];
/** 천장 조명: 심사위원 머리 위로 떨어지는 빛기둥(반전 전 좌표) */
const BEAMS = SEATS.map(({ judgeId, x, y, scale }) => ({ judgeId, x: VIEW_W - x, head: y - 70 * scale }));

/** SVG의 preserveAspectRatio="xMidYMid slice"와 같은 방식으로 400×540 장면을 액자에 꽉 차게 맞춘다. */
function useSliceFit() {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; x: number; y: number } | null>(null);
  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    const observer = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      if (width <= 0 || height <= 0) return;
      const scale = Math.max(width / VIEW_W, height / VIEW_H);
      setFit({ scale, x: (width - VIEW_W * scale) / 2, y: (height - VIEW_H * scale) / 2 });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);
  return [ref, fit] as const;
}

const SVG_LAYER = "absolute inset-0 h-full w-full";

export function JuryScene({ reviews, revealed, curtainPhase, napPhase, audiencePhase, holdRigs = false, behindJudges }: {
  reviews: Review[];
  revealed: ReadonlySet<JudgeId>;
  curtainPhase: number;
  napPhase: number;
  audiencePhase: number;
  /** true인 동안 심사위원 리그를 만들지 않는다(무대 커튼이 다 올라간 뒤에 만든다). */
  holdRigs?: boolean;
  /** 뒤 배경과 심사위원 사이에 그릴 것(풍선 이모티콘). 심사위원·책상 뒤로 지나간다. */
  behindJudges?: ReactNode;
}) {
  const id = useId();
  const chairNapId = `${id}-chair-nap`;
  const deskNapId = `${id}-desk-nap`;
  const byJudge = new Map(reviews.map((review) => [review.judgeId, review]));
  const [frameRef, fit] = useSliceFit();
  const stageStyle: CSSProperties = fit
    ? { width: VIEW_W, height: VIEW_H, transformOrigin: "0 0", transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.scale})` }
    : { width: VIEW_W, height: VIEW_H, visibility: "hidden" };
  return (
    <div ref={frameRef} className="jury-frame h-full w-full">
      {/* 1) 뒤 배경: 커튼·바닥·조명·책상 그림자 */}
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid slice" className={SVG_LAYER} aria-hidden>
        <defs>
          <linearGradient id="juryChairVelvet" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#5a1426" />
            <stop offset="0.5" stopColor="#7a2036" />
            <stop offset="1" stopColor="#5a1426" />
          </linearGradient>
          <SuedeNapPattern id={chairNapId} />
          <linearGradient id="juryBeam" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff0d7" stopOpacity="0.2" />
            <stop offset="1" stopColor="#fff0d7" stopOpacity="0.02" />
          </linearGradient>
          <filter id="juryBlur" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>

        <CurtainBackdrop bottom={WALL_BOTTOM} phase={curtainPhase} napPhase={napPhase} />
        <StageFloor top={WALL_BOTTOM} />

        <g transform={MIRROR}>
          {BEAMS.map(({ judgeId, x, head }) => (
            <polygon key={judgeId} points={`${x - 5},0 ${x + 5},0 ${x + 30},${head + 30} ${x - 30},${head + 30}`} fill="url(#juryBeam)" style={{ mixBlendMode: "screen" }} />
          ))}
          <polygon points={DESK_SHADOW} fill="#000" opacity="0.55" filter="url(#juryBlur)" />
        </g>
      </svg>

      {behindJudges}

      {/* 2) 심사위원: 의자 → 움직이는 그림. 먼 자리부터 */}
      <div className="pointer-events-none absolute left-0 top-0" style={stageStyle} aria-hidden>
        {SEATS_BACK_TO_FRONT.map(({ judgeId, x, y, scale, skew, figure }) => {
          const review = byJudge.get(judgeId);
          if (!review) return null;
          return (
            <div key={judgeId}>
              <svg
                viewBox={`0 0 ${CELL_W} ${CELL_H}`}
                className="absolute"
                style={{ left: x - (CELL_W / 2) * scale, top: y - CELL_H * scale, width: CELL_W * scale, height: CELL_H * scale }}
              >
                <Chair napId={chairNapId} />
              </svg>
              <JudgeCanvas
                judgeId={judgeId}
                set="jury"
                options={{ pad: FIGURE_PAD, light: 1, skew }}
                raised={revealed.has(judgeId)}
                score={review.score}
                hold={holdRigs}
                className="jury-judge absolute"
                style={{ left: figure.left, top: figure.top, width: figure.size, height: figure.size }}
              />
            </div>
          );
        })}
      </div>

      {/* 3) 책상과 관객석 */}
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid slice" className={`pointer-events-none ${SVG_LAYER}`} aria-hidden>
        <defs>
          <linearGradient id="juryDeskFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#6e1d31" />
            <stop offset="1" stopColor="#4a1220" />
          </linearGradient>
          <linearGradient id="juryDeskTop" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#e8dccb" />
            <stop offset="1" stopColor="#cbb9a1" />
          </linearGradient>
          <SuedeNapPattern id={deskNapId} />
        </defs>
        <g transform={MIRROR}>
          <polygon points={DESK_TOP} fill="url(#juryDeskTop)" />
          <polygon points={DESK_TOP} fill={`url(#${deskNapId})`} opacity="0.28" style={{ mixBlendMode: "soft-light" }} />
          <polygon points={DESK_END} fill="#3b0e19" />
          <polygon points={DESK_END} fill={`url(#${deskNapId})`} opacity="0.22" style={{ mixBlendMode: "soft-light" }} />
          <polygon points={DESK_FRONT} fill="url(#juryDeskFront)" />
          <polygon points={DESK_FRONT} fill={`url(#${deskNapId})`} opacity="0.22" style={{ mixBlendMode: "soft-light" }} />
          <polygon points={DESK_BASE} fill="#000" opacity="0.3" />
          <polygon points={DESK_TRIM} fill="#c9a35c" />
        </g>
        <AudienceRow phase={audiencePhase} />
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
