"use client";

import { Fragment, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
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

function points(list: readonly Vec3[]): string {
  return list.map((p) => project(p).map(round).join(",")).join(" ");
}

const DESK_ANGLE = (46 * Math.PI) / 180;
const DESK = { x: 0.8, z: -8.2, length: 4.8, height: 0.82 };
const DESK_EXT = 0.4;
const DESK_DEPTH = 1.05;
/** 책상 길이 방향(반전 전에는 오른쪽으로 갈수록 멀어진다) */
const ALONG: Vec3 = [Math.cos(DESK_ANGLE), 0, -Math.sin(DESK_ANGLE)];
/** 책상 앞면이 향하는 방향(반전 전 오른쪽 아래, 카메라 쪽) */
const FRONT: Vec3 = [Math.sin(DESK_ANGLE), 0, Math.cos(DESK_ANGLE)];

/** 책상 기준 좌표(u: 길이, w: 앞(+)/뒤(−), y: 높이)를 세계 좌표로 */
function deskPoint(u: number, w: number, y: number): Vec3 {
  return [DESK.x + u * ALONG[0] + w * FRONT[0], y, DESK.z + u * ALONG[2] + w * FRONT[2]];
}

const HALF = DESK.length / 2;
// 좌우 반전 후 화면 오른쪽에 보이는 가까운 끝만 늘린다.
const DESK_NEAR = -HALF - DESK_EXT;
const TOP_T = 0.07;
const LIP = 0.04;
const BODY_TOP = DESK.height - TOP_T;

export const DESK_FACES = {
  front: [
    deskPoint(DESK_NEAR, 0, 0), deskPoint(HALF, 0, 0),
    deskPoint(HALF, 0, BODY_TOP), deskPoint(DESK_NEAR, 0, BODY_TOP),
  ],
  end: [
    deskPoint(DESK_NEAR, 0, 0), deskPoint(DESK_NEAR, -DESK_DEPTH, 0),
    deskPoint(DESK_NEAR, -DESK_DEPTH, BODY_TOP), deskPoint(DESK_NEAR, 0, BODY_TOP),
  ],
  top: [
    deskPoint(DESK_NEAR, LIP, DESK.height), deskPoint(HALF, LIP, DESK.height),
    deskPoint(HALF, -DESK_DEPTH, DESK.height), deskPoint(DESK_NEAR, -DESK_DEPTH, DESK.height),
  ],
  trim: [
    deskPoint(DESK_NEAR, LIP, BODY_TOP), deskPoint(HALF, LIP, BODY_TOP),
    deskPoint(HALF, LIP, DESK.height), deskPoint(DESK_NEAR, LIP, DESK.height),
  ],
  topEnd: [
    deskPoint(DESK_NEAR, LIP, BODY_TOP), deskPoint(DESK_NEAR, -DESK_DEPTH, BODY_TOP),
    deskPoint(DESK_NEAR, -DESK_DEPTH, DESK.height), deskPoint(DESK_NEAR, LIP, DESK.height),
  ],
} as const;

// 그림자 다각형도 반전 후 장면 안에 들도록 양 끝 여유를 줄인다.
const SHADOW_SIDE_PAD = 0.05;
export const DESK_POLYGONS = {
  front: points(DESK_FACES.front),
  end: points(DESK_FACES.end),
  top: points(DESK_FACES.top),
  trim: points(DESK_FACES.trim),
  topEnd: points(DESK_FACES.topEnd),
  lipShadow: points([
    deskPoint(DESK_NEAR, 0, BODY_TOP - 0.05), deskPoint(HALF, 0, BODY_TOP - 0.05),
    DESK_FACES.front[2], DESK_FACES.front[3],
  ]),
  base: points([
    DESK_FACES.front[0], DESK_FACES.front[1],
    deskPoint(HALF, 0, 0.07), deskPoint(DESK_NEAR, 0, 0.07),
  ]),
  shadow: points([
    deskPoint(DESK_NEAR - SHADOW_SIDE_PAD, 0.35, 0),
    deskPoint(HALF + SHADOW_SIDE_PAD, 0.35, 0),
    deskPoint(HALF + SHADOW_SIDE_PAD, -DESK_DEPTH, 0),
    deskPoint(DESK_NEAR - SHADOW_SIDE_PAD, -DESK_DEPTH, 0),
  ]),
};
const {
  front: DESK_FRONT, end: DESK_END, top: DESK_TOP, trim: DESK_TRIM, topEnd: DESK_TOP_END,
  lipShadow: DESK_LIP_SHADOW, base: DESK_BASE, shadow: DESK_SHADOW,
} = DESK_POLYGONS;

const SLOT = DESK.length / JUDGE_IDS.length;

/*
 * 심사위원 자리 한 칸(66×172 단위). 칸 아래 끝을 책상 뒤 SEAT_BASE 높이에 맞춘다.
 * 심사위원 그림은 칸과 같은 배율로 의자 앞에 앉힌다. 자리와 그림 위치는 기존 책상 깊이를 기준으로 고정한다.
 */
export const CELL_W = 66;
export const CELL_H = 172;
/** 칸 1단위 = CELL_UNIT 미터 */
const CELL_UNIT = 0.014;
const SEAT_BASE = 0.6;
const SEAT_ANCHOR_DEPTH = 0.85;
const SEAT_BEHIND = SEAT_ANCHOR_DEPTH + 0.3;
const CHAIR_WIDTH_UNIT = 0.88 * CELL_UNIT;
const CHAIR_HALF_W = (CELL_W / 2) * CHAIR_WIDTH_UNIT;
const CHAIR_SHOULDER = SEAT_BASE + (CELL_H - 96) * CELL_UNIT;
const CHAIR_TOP = SEAT_BASE + (CELL_H - 64) * CELL_UNIT;
const CHAIR_T = 0.14;
const SEAT_DEPTH = 0.26;
const SEAT_THICK = 0.1;
const LEG = 0.05;
const CHAIR_ARCH_SEGMENTS = 14;
const CHAIR_LIGHT = normalize([-0.35, 0.85, 0.4]);
const CHAIR_SUEDE = ["#3a0c18", "#7a2036"] as const;
const CHAIR_GOLD = ["#4a3816", "#b08a48"] as const;
const CHAIR_BUTTONS = [[24, 84], [42, 84], [33, 94], [21, 104], [45, 104]] as const;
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
  const backEdgeY = project(deskPoint(u, -SEAT_ANCHOR_DEPTH, DESK.height))[1];
  const figure = {
    left: x - size * (0.5 + FIGURE_PAD),
    top: backEdgeY + size * 0.03 - size * (1 + FIGURE_PAD),
    size: size * (1 + 2 * FIGURE_PAD),
  };
  return { judgeId, x, y, depth, scale, skew, figure, chair: chairGeometry(u) };
});
/** 먼 자리부터 그려 가까운 심사위원이 앞에 오게 한다. */
const SEATS_BACK_TO_FRONT = [...SEATS].sort((a, b) => b.depth - a.depth);

/** 심사위원 그림 좌표(0~1)를 장면 좌표로 옮긴다(팻말 위치 확인용). */
export function figureToScene(seat: (typeof SEATS)[number], [px, py]: readonly [number, number]): [number, number] {
  const { left, top, size } = seat.figure;
  const k = size / (1 + 2 * FIGURE_PAD);
  return [left + (px + FIGURE_PAD) * k, top + (py + FIGURE_PAD) * k];
}

function subtract(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize([x, y, z]: Vec3): Vec3 {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

function facesCamera(normal: Vec3, point: Vec3): boolean {
  return dot(normal, subtract([0, CAMERA_Y, 0], point)) > 0;
}

function mixHex(dark: string, light: string, k: number): string {
  const channels = [1, 3, 5].map((offset) => {
    const a = parseInt(dark.slice(offset, offset + 2), 16);
    const b = parseInt(light.slice(offset, offset + 2), 16);
    return Math.round(a + (b - a) * k).toString(16).padStart(2, "0");
  });
  return `#${channels.join("")}`;
}

function chairFill(normal: Vec3, [dark, light]: readonly [string, string]): string {
  const k = Math.max(0, Math.min(1, 0.5 + 0.5 * dot(normal, CHAIR_LIGHT)));
  return mixHex(dark, light, k);
}

type BoxFace = {
  side: "left" | "right" | "back" | "front" | "bottom" | "top";
  normal: Vec3;
  vertices: readonly Vec3[];
};

/** 의자 직육면체에서 카메라를 향하는 면만 돌려준다. */
export function chairBox(u: number, aMin: number, aMax: number, wMin: number, wMax: number, yMin: number, yMax: number): BoxFace[] {
  const backLeft = deskPoint(u + aMin, wMin, yMin);
  const backRight = deskPoint(u + aMax, wMin, yMin);
  const frontLeft = deskPoint(u + aMin, wMax, yMin);
  const frontRight = deskPoint(u + aMax, wMax, yMin);
  const backLeftTop = deskPoint(u + aMin, wMin, yMax);
  const backRightTop = deskPoint(u + aMax, wMin, yMax);
  const frontLeftTop = deskPoint(u + aMin, wMax, yMax);
  const frontRightTop = deskPoint(u + aMax, wMax, yMax);
  const faces: BoxFace[] = [
    { side: "left", normal: [-ALONG[0], 0, -ALONG[2]], vertices: [backLeft, frontLeft, frontLeftTop, backLeftTop] },
    { side: "right", normal: ALONG, vertices: [frontRight, backRight, backRightTop, frontRightTop] },
    { side: "back", normal: [-FRONT[0], 0, -FRONT[2]], vertices: [backRight, backLeft, backLeftTop, backRightTop] },
    { side: "front", normal: FRONT, vertices: [frontLeft, frontRight, frontRightTop, frontLeftTop] },
    { side: "bottom", normal: [0, -1, 0], vertices: [backLeft, backRight, frontRight, frontLeft] },
    { side: "top", normal: [0, 1, 0], vertices: [frontLeftTop, frontRightTop, backRightTop, backLeftTop] },
  ];
  return faces.filter(({ normal, vertices }) => facesCamera(normal, vertices[0]));
}

function projectChairFaces(faces: BoxFace[], colors: readonly [string, string]) {
  return faces.map(({ side, normal, vertices }) => ({ side, vertices, points: points(vertices), fill: chairFill(normal, colors) }));
}

function chairOutline(halfWidth: number, shoulder: number, top: number): Vec2[] {
  const arch = Array.from({ length: CHAIR_ARCH_SEGMENTS - 1 }, (_, index): Vec2 => {
    const angle = ((index + 1) * Math.PI) / CHAIR_ARCH_SEGMENTS;
    return [-halfWidth * Math.cos(angle), shoulder + (top - shoulder) * Math.sin(angle)];
  });
  return [[-halfWidth, SEAT_BASE], [-halfWidth, shoulder], ...arch, [halfWidth, shoulder], [halfWidth, SEAT_BASE]];
}

function chairGeometry(u: number) {
  const backrestFront = -SEAT_BEHIND;
  const seatBack = backrestFront - CHAIR_T;
  const seatFront = backrestFront + SEAT_DEPTH;
  const seatBottom = SEAT_BASE - SEAT_THICK;
  const outline = chairOutline(CHAIR_HALF_W, CHAIR_SHOULDER, CHAIR_TOP);
  const front = outline.map(([a, h]) => deskPoint(u + a, backrestFront, h));
  const back = outline.map(([a, h]) => deskPoint(u + a, seatBack, h));
  // 왼쪽 아래부터 이어지는 윤곽의 변과 뒤쪽 방향을 외적하면 바깥쪽 법선이 된다.
  const rim = front.slice(0, -1).map((start, index) => {
    const end = front[index + 1];
    const backStart = back[index];
    const normal = normalize(cross(subtract(end, start), subtract(backStart, start)));
    return {
      points: points([start, end, back[index + 1], backStart]),
      visible: facesCamera(normal, start),
      fill: chairFill(normal, CHAIR_SUEDE),
    };
  });
  const inset = chairOutline(CHAIR_HALF_W - 6 * CHAIR_WIDTH_UNIT, CHAIR_SHOULDER - 2 * CELL_UNIT, CHAIR_TOP - 7 * CELL_UNIT);
  const buttons = CHAIR_BUTTONS.map(([x, y]) => project(deskPoint(
    u + (x - CELL_W / 2) * CHAIR_WIDTH_UNIT,
    -SEAT_BEHIND + 0.005,
    SEAT_BASE + (CELL_H - y) * CELL_UNIT,
  )));
  const seat = projectChairFaces(chairBox(u, -CHAIR_HALF_W, CHAIR_HALF_W, seatBack, seatFront, seatBottom, SEAT_BASE), CHAIR_SUEDE);
  const legInset = CHAIR_HALF_W - 0.05;
  const legHalf = LEG / 2;
  // u가 큰 쪽 다리가 더 멀다.
  const legsAt = (w: number) => [legInset, -legInset].map((a) => projectChairFaces(
    chairBox(u, a - legHalf, a + legHalf, w - legHalf, w + legHalf, 0, seatBottom), CHAIR_GOLD,
  ));
  return {
    front: points(front),
    rim,
    inset: points(inset.map(([a, h]) => deskPoint(u + a, -SEAT_BEHIND, h))),
    buttons,
    seat,
    seatEdge: points([
      deskPoint(u - CHAIR_HALF_W, seatFront, SEAT_BASE),
      deskPoint(u + CHAIR_HALF_W, seatFront, SEAT_BASE),
    ]),
    backLegs: legsAt(seatBack + 0.04),
    frontLegs: legsAt(seatFront - 0.04),
  };
}

function NapLayers({ points, patternId, softLightOpacity = 0.28, overlay = true }: {
  points: string;
  patternId: string;
  softLightOpacity?: number;
  overlay?: boolean;
}) {
  const fill = `url(#${patternId})`;
  return (
    <>
      <polygon points={points} fill={fill} opacity={softLightOpacity} style={{ mixBlendMode: "soft-light" }} />
      {overlay && <polygon points={points} fill={fill} opacity={0.06} style={{ mixBlendMode: "overlay" }} />}
    </>
  );
}

type ChairGeometry = ReturnType<typeof chairGeometry>;

function ChairLegs({ legs }: { legs: ChairGeometry["backLegs"] }) {
  return legs.flat().map((face) => (
    <polygon key={face.points} points={face.points} fill={face.fill} stroke={face.fill} strokeWidth={0.5} />
  ));
}

function Chair({ chair, scale, napId }: { chair: ChairGeometry; scale: number; napId: string }) {
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className="absolute left-0 top-0" style={{ width: VIEW_W, height: VIEW_H }} overflow="visible" aria-hidden>
      <g transform={MIRROR}>
        <ChairLegs legs={chair.backLegs} />
        {chair.rim.map((face) => face.visible && (
          <Fragment key={face.points}>
            <polygon points={face.points} fill={face.fill} stroke={face.fill} strokeWidth={0.5} />
            <NapLayers points={face.points} patternId={napId} softLightOpacity={0.2} overlay={false} />
          </Fragment>
        ))}
        <polygon points={chair.front} fill="url(#juryChairVelvet)" />
        <NapLayers points={chair.front} patternId={napId} />
        <polyline points={chair.front} fill="none" stroke="#c9a35c" strokeWidth={1.6 * scale} strokeLinejoin="round" />
        <polyline points={chair.inset} fill="none" stroke="#000" strokeOpacity={0.18} strokeWidth={scale} />
        {chair.buttons.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={1.3 * scale} fill="#e0c07e" opacity={0.8} />
        ))}
        {chair.seat.map((face) => (
          <Fragment key={face.side}>
            <polygon points={face.points} fill={face.fill} stroke={face.fill} strokeWidth={0.5} />
            <NapLayers points={face.points} patternId={napId} softLightOpacity={face.side === "top" ? undefined : 0.2} overlay={face.side === "top"} />
          </Fragment>
        ))}
        <polyline points={chair.seatEdge} fill="none" stroke="#c9a35c" strokeWidth={1.2 * scale} />
        <ChairLegs legs={chair.frontLegs} />
      </g>
    </svg>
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
  const deskNapStrongId = `${id}-desk-nap-strong`;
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
          <SuedeNapPattern id={chairNapId} strength="strong" />
          <linearGradient id="juryBeamOuter" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff0d7" stopOpacity="0.18" />
            <stop offset="0.6" stopColor="#fff0d7" stopOpacity="0.08" />
            <stop offset="1" stopColor="#fff0d7" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="juryBeamCore" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff0d7" stopOpacity="0.16" />
            <stop offset="0.6" stopColor="#fff0d7" stopOpacity="0.07" />
            <stop offset="1" stopColor="#fff0d7" stopOpacity="0" />
          </linearGradient>
          <filter id="juryBeamSoft" x="-60%" y="-10%" width="220%" height="120%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <filter id="juryBlur" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>

        <CurtainBackdrop bottom={WALL_BOTTOM} phase={curtainPhase} napPhase={napPhase} />
        <StageFloor top={WALL_BOTTOM} />

        <g transform={MIRROR}>
          {BEAMS.map(({ judgeId, x, head }) => (
            <Fragment key={judgeId}>
              <polygon
                points={`${x - 5},0 ${x + 5},0 ${x + 30},${head + 30} ${x - 30},${head + 30}`}
                fill="url(#juryBeamOuter)"
                filter="url(#juryBeamSoft)"
                style={{ mixBlendMode: "screen" }}
              />
              <polygon
                points={`${x - 2.5},0 ${x + 2.5},0 ${x + 15},${head + 30} ${x - 15},${head + 30}`}
                fill="url(#juryBeamCore)"
                filter="url(#juryBeamSoft)"
                style={{ mixBlendMode: "screen" }}
              />
            </Fragment>
          ))}
          <polygon points={DESK_SHADOW} fill="#000" opacity="0.55" filter="url(#juryBlur)" />
        </g>
      </svg>

      {behindJudges}

      {/* 2) 심사위원: 의자 → 움직이는 그림. 먼 자리부터 */}
      <div className="pointer-events-none absolute left-0 top-0" style={stageStyle} aria-hidden>
        {SEATS_BACK_TO_FRONT.map(({ judgeId, scale, skew, figure, chair }) => {
          const review = byJudge.get(judgeId);
          if (!review) return null;
          return (
            <div key={judgeId}>
              <Chair chair={chair} scale={scale} napId={chairNapId} />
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
          <SuedeNapPattern id={deskNapStrongId} strength="strong" />
        </defs>
        <g transform={MIRROR}>
          <polygon points={DESK_END} fill="#3b0e19" stroke="#3b0e19" strokeWidth={0.6} strokeLinejoin="round" />
          <NapLayers points={DESK_END} patternId={deskNapStrongId} softLightOpacity={0.3} />
          <polygon points={DESK_FRONT} fill="url(#juryDeskFront)" stroke="url(#juryDeskFront)" strokeWidth={0.6} strokeLinejoin="round" />
          <NapLayers points={DESK_FRONT} patternId={deskNapStrongId} />
          <polygon points={DESK_LIP_SHADOW} fill="#000" opacity={0.25} />
          <polygon points={DESK_BASE} fill="#000" opacity="0.3" />
          <polygon points={DESK_TOP_END} fill="#a8843f" stroke="#a8843f" strokeWidth={0.6} strokeLinejoin="round" />
          <polygon points={DESK_TOP} fill="url(#juryDeskTop)" stroke="url(#juryDeskTop)" strokeWidth={0.6} strokeLinejoin="round" />
          <polygon points={DESK_TOP} fill={`url(#${deskNapId})`} opacity="0.28" style={{ mixBlendMode: "soft-light" }} />
          <polygon points={DESK_TRIM} fill="#c9a35c" stroke="#c9a35c" strokeWidth={0.6} strokeLinejoin="round" />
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
