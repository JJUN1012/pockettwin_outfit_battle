"use client";

import { useEffect, useState } from "react";
import type { Outfit } from "../../../data/outfits";
import {
  RUNWAY_ARRIVE_MS,
  RUNWAY_CURTAIN_HOLD_MS,
  RUNWAY_CURTAIN_MS,
  RUNWAY_CURTAIN_RISE_MS,
  RUNWAY_STAND_MS,
  RUNWAY_STEP_WINDOWS,
  RUNWAY_WALK_MS,
} from "../../../lib/game/reveal";

/*
 * 패션쇼 런웨이(직접 그린 무대). 좌표는 viewBox 400×540.
 * 뒤에서 앞으로: 벽과 문 → 런웨이 바닥과 원형 단 → 조명 → 모델(코디 사진) → 런웨이 커튼 → 양옆 커튼·장식 천 → 관객석과 사진기자.
 * 런웨이 커튼은 닫힌 채 시작해 위로 올라가고, 모델은 커튼이 다 열린 뒤 걸어 나온다.
 * 모델 이동은 app/globals.css의 .runway-model 키프레임이 맡는다(문 앞 y≈216 → 원형 단 y≈448).
 */

const VIEW_W = 400;
const VIEW_H = 540;
const DOOR = { x: 168, y: 96, w: 64, h: 120 };
const RUNWAY_FAR = { y: 216, left: 176, right: 224 };
const RUNWAY_NEAR = { y: 432, left: 98, right: 302 };
/** 원형 단 앞면 아래 끝(cy + ry + depth = 501)이 짧은 창(slice로 y≈505까지 보임)에서도 잘리지 않게 한다. */
const STAGE = { cx: 200, cy: 448, rx: 132, ry: 31, depth: 22 };

/** 런웨이 가장자리 전구: 멀수록 작고 흐리다. */
function edgeBulbs(side: "left" | "right") {
  const fromX = side === "left" ? RUNWAY_FAR.left : RUNWAY_FAR.right;
  const toX = side === "left" ? RUNWAY_NEAR.left : RUNWAY_NEAR.right;
  return Array.from({ length: 11 }, (_, index) => {
    // 원근 때문에 가까울수록 간격이 넓어지도록 제곱으로 배치한다.
    const t = (index / 10) ** 1.35;
    return {
      x: fromX + (toX - fromX) * t,
      y: RUNWAY_FAR.y + (RUNWAY_NEAR.y - RUNWAY_FAR.y) * t,
      r: 0.8 + t * 1.9,
      opacity: 0.45 + t * 0.55,
    };
  });
}

function Drape({ flip = false }: { flip?: boolean }) {
  return (
    <g transform={flip ? `translate(${VIEW_W} 0) scale(-1 1)` : undefined}>
      <path d="M0 0 L96 0 C84 64 62 146 36 206 C30 236 36 292 50 334 L0 334 Z" fill="url(#velvet)" />
      {/* 주름 */}
      <path d="M22 0 C22 80 18 150 14 210 M48 0 C44 80 34 150 24 206 M72 0 C64 70 48 140 32 204" fill="none" stroke="#000" strokeOpacity="0.28" strokeWidth="3" />
      <path d="M34 0 C33 80 27 150 20 208 M60 0 C55 76 42 146 28 205" fill="none" stroke="#fff" strokeOpacity="0.07" strokeWidth="2" />
      {/* 금색 끈으로 묶음 */}
      <path d="M8 210 Q30 222 44 206" fill="none" stroke="#c9a35c" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="44" cy="207" r="3.6" fill="#e0c07e" />
      <path d="M44 210 L41 230 M44 210 L47 229" stroke="#c9a35c" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  );
}

function Valance() {
  // 오른쪽 끝에서 왼쪽으로 물결 아랫단을 그린다(-20 ~ 420, 폭 40씩).
  const scallops = Array.from({ length: 11 }, (_, index) => {
    const x = VIEW_W + 20 - index * 40;
    return `Q${x - 20} 54 ${x - 40} 32`;
  }).join(" ");
  return (
    <g style={{ filter: "drop-shadow(0 4px 4px rgba(0,0,0,0.5))" }}>
      <path d={`M-20 0 H${VIEW_W + 20} V32 ${scallops} Z`} fill="url(#velvet)" />
      <path d="M0 22 H400" stroke="#c9a35c" strokeWidth="1.6" strokeOpacity="0.85" />
      <path d="M0 26 H400" stroke="#c9a35c" strokeWidth="0.6" strokeOpacity="0.5" strokeDasharray="1.5 3" />
    </g>
  );
}

/** 원형 단 도착 시점 기준 카메라 플래시 시점(ms). */
const FLASH_OFFSETS = { left: [40, 720], right: [280, 1120] } as const;

/** 런웨이 커튼: 주름진 벨벳 천이 무대 전체를 가린다(아랫단은 금색 술). */
function RunwayCurtain({ delayMs }: { delayMs: number }) {
  const bottom = 506;
  const scallops = Array.from({ length: 11 }, (_, index) => {
    const x = VIEW_W + 20 - index * 40;
    return `Q${x - 20} ${bottom + 12} ${x - 40} ${bottom}`;
  }).join(" ");
  return (
    <g
      className="runway-curtain"
      style={{ animationDuration: `${RUNWAY_CURTAIN_RISE_MS}ms`, animationDelay: `${delayMs + RUNWAY_CURTAIN_HOLD_MS}ms` }}
    >
      <path d={`M-20 0 H${VIEW_W + 20} V${bottom} ${scallops} Z`} fill="url(#curtainFolds)" />
      <rect x="-20" width={VIEW_W + 40} height={bottom} fill="url(#curtainShade)" />
      <path d={`M-20 ${bottom - 8} H${VIEW_W + 20}`} stroke="#c9a35c" strokeWidth="2" strokeOpacity="0.85" />
      <path d={`M-20 ${bottom - 3} H${VIEW_W + 20}`} stroke="#c9a35c" strokeWidth="0.8" strokeOpacity="0.5" strokeDasharray="1.5 3" />
    </g>
  );
}

function Camera({ flip = false, flashDelays }: { flip?: boolean; flashDelays: number[] }) {
  return (
    <g transform={flip ? `translate(${VIEW_W} 0) scale(-1 1)` : undefined}>
      <g transform="translate(46 492) rotate(-24)">
        {/* 플래시 빛 */}
        {flashDelays.map((delay) => (
          <circle
            key={delay}
            className="runway-flash"
            style={{ ["--flash-delay" as string]: `${delay}ms` }}
            cx="6"
            cy="-20"
            r="46"
            fill="url(#flash)"
          />
        ))}
        <rect x="-4" y="-25" width="20" height="9" rx="2" fill="#2a2638" stroke="#4a4462" strokeWidth="1" />
        <rect x="-22" y="-16" width="44" height="28" rx="6" fill="#1d1a2b" stroke="#4a4462" strokeWidth="1.2" />
        <rect x="14" y="-11" width="22" height="18" rx="4" fill="#26223a" stroke="#4a4462" strokeWidth="1.2" />
        <circle cx="36" cy="-2" r="8" fill="#0d0b18" stroke="#6a6290" strokeWidth="1.4" />
        <circle cx="34" cy="-4" r="2.4" fill="#fff" fillOpacity="0.5" />
        <circle cx="-12" cy="-9" r="2" fill="#e0566f" />
      </g>
    </g>
  );
}

function Audience() {
  const heads = Array.from({ length: 13 }, (_, index) => ({ x: index * 33 + (index % 2) * 6 - 4, y: 528 + (index % 3) * 4 }));
  return (
    <g>
      {heads.map(({ x, y }) => (
        <g key={x}>
          <ellipse cx={x} cy={y + 22} rx="19" ry="14" fill="#0a0815" />
          <circle cx={x} cy={y} r="11" fill="#0a0815" stroke="#c9a35c" strokeOpacity="0.16" strokeWidth="1" />
        </g>
      ))}
    </g>
  );
}

/**
 * delayMs: 장면 시작을 늦춘다(첫 참가자 앞에서 화면 전체 커튼이 걷히는 동안). 그동안 커튼은 닫혀 있다.
 */
export function RunwayScene({ outfit, lookNumber, delayMs = 0 }: { outfit: Outfit; lookNumber: number; delayMs?: number }) {
  const [walking, setWalking] = useState(false);

  // 걷는 구간에만 걸음 흔들림을 켠다(커튼 뒤에서 기다리는 동안과 포즈를 취하고 서 있는 동안에는 멈춘다).
  useEffect(() => {
    const timers = RUNWAY_STEP_WINDOWS.flatMap(([start, end]) => [
      setTimeout(() => setWalking(true), delayMs + start),
      setTimeout(() => setWalking(false), delayMs + end),
    ]);
    return () => {
      timers.forEach(clearTimeout);
      // 화면이 숨겨졌다 돌아오면(뒤로·앞으로 가기) CSS 워킹은 처음부터 다시 시작하므로 걸음 상태도 되돌린다.
      setWalking(false);
    };
  }, [delayMs]);

  const look = String(lookNumber).padStart(2, "0");
  const walkStart = delayMs + RUNWAY_CURTAIN_MS;
  const arrive = delayMs + RUNWAY_ARRIVE_MS;
  const runwayPath = `M${RUNWAY_FAR.left} ${RUNWAY_FAR.y} L${RUNWAY_FAR.right} ${RUNWAY_FAR.y} L${RUNWAY_NEAR.right} ${RUNWAY_NEAR.y} L${RUNWAY_NEAR.left} ${RUNWAY_NEAR.y} Z`;
  const { cx, cy, rx, ry, depth } = STAGE;

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      role="img"
      aria-label={`LOOK ${look} 런웨이 워킹`}
    >
      <defs>
        <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#120f24" />
          <stop offset="1" stopColor="#231d40" />
        </linearGradient>
        <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f0d1d" />
          <stop offset="1" stopColor="#07060f" />
        </linearGradient>
        <linearGradient id="velvet" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5e0f22" />
          <stop offset="0.5" stopColor="#9b2340" />
          <stop offset="1" stopColor="#6a1328" />
        </linearGradient>
        <linearGradient id="runway" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#221c3c" />
          <stop offset="1" stopColor="#3c3366" />
        </linearGradient>
        <linearGradient id="stageTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a3163" />
          <stop offset="1" stopColor="#4d4380" />
        </linearGradient>
        <linearGradient id="stageSide" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#120f22" />
          <stop offset="0.5" stopColor="#2a2448" />
          <stop offset="1" stopColor="#120f22" />
        </linearGradient>
        <linearGradient id="doorLight" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff7e6" />
          <stop offset="1" stopColor="#f1c986" />
        </linearGradient>
        <linearGradient id="beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3dc" stopOpacity="0" />
          <stop offset="0.35" stopColor="#fff3dc" stopOpacity="0.1" />
          <stop offset="1" stopColor="#fff3dc" stopOpacity="0.16" />
        </linearGradient>
        <linearGradient id="curtainFold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5a0e20" />
          <stop offset="0.3" stopColor="#84192f" />
          <stop offset="0.5" stopColor="#b02a49" />
          <stop offset="0.7" stopColor="#8c1c34" />
          <stop offset="1" stopColor="#5a0e20" />
        </linearGradient>
        <pattern id="curtainFolds" width="30" height="10" patternUnits="userSpaceOnUse">
          <rect width="30" height="10" fill="url(#curtainFold)" />
        </pattern>
        <linearGradient id="curtainShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.35" />
          <stop offset="0.25" stopColor="#000" stopOpacity="0" />
          <stop offset="0.8" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.3" />
        </linearGradient>
        <radialGradient id="pool">
          <stop offset="0" stopColor="#fff3dc" stopOpacity="0.32" />
          <stop offset="1" stopColor="#fff3dc" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="doorGlow">
          <stop offset="0" stopColor="#f6c98a" stopOpacity="0.45" />
          <stop offset="1" stopColor="#f6c98a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="flash">
          <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
          <stop offset="0.25" stopColor="#ffffff" stopOpacity="0.7" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <clipPath id="doorway">
          <path d={`M${DOOR.x} ${DOOR.y + DOOR.h} V${DOOR.y + DOOR.w / 2} A${DOOR.w / 2} ${DOOR.w / 2} 0 0 1 ${DOOR.x + DOOR.w} ${DOOR.y + DOOR.w / 2} V${DOOR.y + DOOR.h} Z`} />
        </clipPath>
      </defs>

      {/* 벽과 바닥 */}
      <rect width={VIEW_W} height={RUNWAY_FAR.y} fill="url(#wall)" />
      <rect y={RUNWAY_FAR.y} width={VIEW_W} height={VIEW_H - RUNWAY_FAR.y} fill="url(#floor)" />
      <path d="M0 216 H400" stroke="#c9a35c" strokeOpacity="0.25" />

      {/* 문: 안쪽에서 따뜻한 빛이 새어 나온다 */}
      <ellipse cx="200" cy="170" rx="120" ry="90" fill="url(#doorGlow)" />
      <g clipPath="url(#doorway)">
        <rect x={DOOR.x} y={DOOR.y} width={DOOR.w} height={DOOR.h} fill="#3b2a2a" />
        <rect
          className="runway-door-light"
          style={{ animationDuration: `${RUNWAY_WALK_MS + RUNWAY_STAND_MS}ms`, animationDelay: `${walkStart}ms` }}
          x={DOOR.x} y={DOOR.y} width={DOOR.w} height={DOOR.h} fill="url(#doorLight)" />
      </g>
      <path
        d={`M${DOOR.x - 5} ${DOOR.y + DOOR.h} V${DOOR.y + DOOR.w / 2} A${DOOR.w / 2 + 5} ${DOOR.w / 2 + 5} 0 0 1 ${DOOR.x + DOOR.w + 5} ${DOOR.y + DOOR.w / 2} V${DOOR.y + DOOR.h}`}
        fill="none"
        stroke="#c9a35c"
        strokeWidth="2"
      />

      {/* 런웨이와 원형 단 */}
      <path d={runwayPath} fill="url(#runway)" />
      <path d={`M200 ${RUNWAY_FAR.y} V${RUNWAY_NEAR.y}`} stroke="#fff" strokeOpacity="0.06" strokeWidth="1.2" strokeDasharray="5 6" />
      <path
        d={`M${cx - rx} ${cy} V${cy + depth} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy + depth} V${cy} A${rx} ${ry} 0 0 1 ${cx - rx} ${cy} Z`}
        fill="url(#stageSide)"
      />
      <path d={`M${cx - rx} ${cy + depth} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy + depth}`} fill="none" stroke="#c9a35c" strokeOpacity="0.5" strokeWidth="1.2" />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#stageTop)" stroke="#c9a35c" strokeOpacity="0.75" strokeWidth="1.4" />
      {(["left", "right"] as const).flatMap((side) =>
        edgeBulbs(side).map(({ x, y, r, opacity }) => (
          <circle key={`${side}-${x}`} cx={x} cy={y} r={r} fill="#ffe6b0" opacity={opacity} />
        )),
      )}

      {/* 위에서 내려오는 조명과 단 위의 빛 웅덩이 */}
      <path d={`M182 0 L218 0 L${cx + rx + 6} ${cy} L${cx - rx - 6} ${cy} Z`} fill="url(#beam)" style={{ mixBlendMode: "screen" }} />
      <ellipse cx={cx} cy={cy} rx={rx - 12} ry={ry - 6} fill="url(#pool)" />

      {/* 모델: 커튼 뒤 문 앞에 서 있다가, 커튼이 다 열리면 걸어 나와 원형 단에서 포즈를 취하고 그대로 서 있는다 */}
      <g className="runway-model" style={{ animationDuration: `${RUNWAY_WALK_MS + RUNWAY_STAND_MS}ms`, animationDelay: `${walkStart}ms` }}>
        <g className={`runway-step ${walking ? "is-walking" : ""}`}>
          <ellipse cx="0" cy="-3" rx="86" ry="11" fill="#000" opacity="0.4" />
          {/* 코디 그림 아래쪽 투명 여백만큼 내려 발이 그림자 위에 닿게 한다. */}
          <image href={`/${outfit.imageRef}`} x="-118" y="-160" width="236" height="172" preserveAspectRatio="xMidYMax meet" />
        </g>
      </g>

      {/* 런웨이 커튼(위로 올라가 장식 천 뒤로 숨는다)과 양옆 커튼 */}
      <RunwayCurtain delayMs={delayMs} />
      <Drape />
      <Drape flip />
      <Valance />

      {/* LOOK 번호 */}
      <g style={{ fontFamily: "var(--font-latin)" }}>
        <text x="24" y="76" fill="#c9a35c" fontSize="10" letterSpacing="3.5" fontWeight="600">
          LOOK
        </text>
        <text x="22" y="112" fill="#f2e5c6" fontSize="40" fontWeight="900">
          {look}
        </text>
      </g>

      {/* 관객석과 사진기자: 포즈 순간 플래시가 터진다 */}
      <Audience />
      <Camera flashDelays={FLASH_OFFSETS.left.map((offset) => arrive + offset)} />
      <Camera flip flashDelays={FLASH_OFFSETS.right.map((offset) => arrive + offset)} />
      <rect className="runway-flash" style={{ ["--flash-delay" as string]: `${arrive + FLASH_OFFSETS.left[0]}ms` }} width={VIEW_W} height={VIEW_H} fill="#fff" fillOpacity="0.12" />
    </svg>
  );
}
