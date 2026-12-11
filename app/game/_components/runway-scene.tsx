"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Outfit } from "../../../data/outfits";
import { CURTAIN_BOTTOM, DRAPES_VIEW_H as VIEW_H, DRAPES_VIEW_W as VIEW_W } from "../../../lib/game/drapes";
import { RUNWAY_ARRIVE_MS, RUNWAY_STAND_MS, RUNWAY_STEP_WINDOWS, RUNWAY_WALK_MS } from "../../../lib/game/reveal";
import { CurtainBackdrop } from "./show-drapes";
import { AudienceRow, StageFloor } from "./stage-floor";

/*
 * 패션쇼 런웨이(직접 그린 무대). 좌표는 viewBox 400×540.
 * 뒤에서 앞으로: 커튼과 문 → 런웨이 바닥과 원형 단 → 조명 → 모델(코디 사진) → 관객석과 사진기자.
 * 모델 이동은 app/globals.css의 .runway-model 키프레임이 맡는다(문 앞 y≈216 → 원형 단 y≈448).
 */

const DOOR = { x: 168, y: 96, w: 64, h: 120 };
const RUNWAY_FAR = { y: CURTAIN_BOTTOM, left: 176, right: 224 };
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

/** 원형 단 도착 시점 기준 카메라 플래시 시점(ms). */
const FLASH_OFFSETS = { left: [40, 720], right: [280, 1120] } as const;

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
        <rect x="-4" y="-25" width="20" height="9" rx="2" fill="#141120" stroke="#1d1a2a" strokeWidth="0.6" strokeOpacity="0.5" />
        <rect x="-22" y="-16" width="44" height="28" rx="6" fill="#100e1a" stroke="#1d1a2a" strokeWidth="0.6" strokeOpacity="0.5" />
        <rect x="14" y="-11" width="22" height="18" rx="4" fill="#13111e" stroke="#1d1a2a" strokeWidth="0.6" strokeOpacity="0.5" />
        <circle cx="36" cy="-2" r="8" fill="#08070f" stroke="#25213a" strokeWidth="0.7" strokeOpacity="0.6" />
        <circle cx="34" cy="-4" r="2.4" fill="#fff" fillOpacity="0.16" />
        <circle cx="-12" cy="-9" r="2" fill="#7a2e3e" opacity="0.7" />
      </g>
    </g>
  );
}

/**
 * delayMs: 장면 시작을 늦춘다(첫 참가자 앞에서 화면 전체 커튼이 걷히는 동안). 그동안 모델은 문 앞에 서 있다.
 */
export function RunwayScene({ outfit, lookNumber, delayMs = 0, showModel = true, behindModel }: {
  outfit: Outfit;
  lookNumber: number;
  delayMs?: number;
  showModel?: boolean;
  /** 배경(무대·조명)과 모델·관객석 사이에 그릴 것(풍선 이모티콘). 모델 뒤로 지나간다. */
  behindModel?: ReactNode;
}) {
  const [walking, setWalking] = useState(false);

  // 걷는 구간에만 걸음 흔들림을 켠다(포즈를 취하고 서 있는 동안에는 멈춘다).
  useEffect(() => {
    if (!showModel) return;
    const timers = RUNWAY_STEP_WINDOWS.flatMap(([start, end]) => [
      setTimeout(() => setWalking(true), delayMs + start),
      setTimeout(() => setWalking(false), delayMs + end),
    ]);
    return () => {
      timers.forEach(clearTimeout);
      // 화면이 숨겨졌다 돌아오면(뒤로·앞으로 가기) CSS 워킹은 처음부터 다시 시작하므로 걸음 상태도 되돌린다.
      setWalking(false);
    };
  }, [delayMs, showModel]);

  const look = String(lookNumber).padStart(2, "0");
  const walkStart = delayMs;
  const arrive = delayMs + RUNWAY_ARRIVE_MS;
  const runwayPath = `M${RUNWAY_FAR.left} ${RUNWAY_FAR.y} L${RUNWAY_FAR.right} ${RUNWAY_FAR.y} L${RUNWAY_NEAR.right} ${RUNWAY_NEAR.y} L${RUNWAY_NEAR.left} ${RUNWAY_NEAR.y} Z`;
  const { cx, cy, rx, ry, depth } = STAGE;

  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      role="img"
      aria-label={showModel ? `LOOK ${look} 런웨이 워킹` : "빈 런웨이"}
    >
      <defs>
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
        <linearGradient id="beamOuter" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3dc" stopOpacity="0" />
          <stop offset="0.3" stopColor="#fff3dc" stopOpacity="0.08" />
          <stop offset="0.85" stopColor="#fff3dc" stopOpacity="0.13" />
          <stop offset="1" stopColor="#fff3dc" stopOpacity="0.05" />
        </linearGradient>
        <linearGradient id="beamCore" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3dc" stopOpacity="0" />
          <stop offset="0.3" stopColor="#fff3dc" stopOpacity="0.11" />
          <stop offset="0.85" stopColor="#fff3dc" stopOpacity="0.16" />
          <stop offset="1" stopColor="#fff3dc" stopOpacity="0.06" />
        </linearGradient>
        <filter id="beamSoft" x="-25%" y="-10%" width="150%" height="120%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <radialGradient id="pool">
          <stop offset="0" stopColor="#fff3dc" stopOpacity="0.34" />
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

      {/* 커튼과 바닥 */}
      <CurtainBackdrop bottom={RUNWAY_FAR.y} />
      <StageFloor top={RUNWAY_FAR.y} />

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
      <path d={`M${cx - rx} ${cy + depth} A${rx} ${ry} 0 0 0 ${cx + rx} ${cy + depth}`} fill="none" stroke="#c9a35c" strokeOpacity="0.22" strokeWidth="0.8" />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="url(#stageTop)" stroke="#c9a35c" strokeOpacity="0.32" strokeWidth="0.9" />
      {(["left", "right"] as const).flatMap((side) =>
        edgeBulbs(side).map(({ x, y, r, opacity }) => (
          <circle key={`${side}-${x}`} cx={x} cy={y} r={r} fill="#ffe6b0" opacity={opacity} />
        )),
      )}

      {/* 위에서 내려오는 조명과 단 위의 빛 웅덩이 */}
      <path
        d={`M182 0 L218 0 L${cx + rx + 6} ${cy} L${cx - rx - 6} ${cy} Z`}
        fill="url(#beamOuter)"
        filter="url(#beamSoft)"
        style={{ mixBlendMode: "screen" }}
      />
      <path
        d={`M190 0 L210 0 L${cx + rx * 0.62} ${cy} L${cx - rx * 0.62} ${cy} Z`}
        fill="url(#beamCore)"
        filter="url(#beamSoft)"
        style={{ mixBlendMode: "screen" }}
      />
      <ellipse cx={cx} cy={cy} rx={rx - 12} ry={ry - 6} fill="url(#pool)" filter="url(#beamSoft)" />

      {/* 모델: 문에서 걸어 나와 원형 단에서 포즈를 취하고 그대로 서 있는다 */}
      {showModel && (
        <g className="runway-model" style={{ animationDuration: `${RUNWAY_WALK_MS + RUNWAY_STAND_MS}ms`, animationDelay: `${walkStart}ms` }}>
          <g className={`runway-step ${walking ? "is-walking" : ""}`}>
            <ellipse cx="0" cy="-3" rx="86" ry="11" fill="#000" opacity="0.4" />
            {/* 코디 그림 아래쪽 투명 여백만큼 내려 발이 그림자 위에 닿게 한다. */}
            <image href={`/${outfit.imageRef}`} x="-118" y="-160" width="236" height="172" preserveAspectRatio="xMidYMax meet" />
          </g>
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
      </svg>

      {/* 2) 배경과 모델 사이(풍선 이모티콘) */}
      {behindModel}

      {/* 3) 모델과 관객석: 같은 좌표계로 위에 겹친다(그라데이션은 1)의 정의를 함께 쓴다). */}
      <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
        {/* 모델: 문에서 걸어 나와 원형 단에서 포즈를 취하고 그대로 서 있는다 */}
        {showModel && (
          <g className="runway-model" style={{ animationDuration: `${RUNWAY_WALK_MS + RUNWAY_STAND_MS}ms`, animationDelay: `${walkStart}ms` }}>
            <g className={`runway-step ${walking ? "is-walking" : ""}`}>
              <ellipse cx="0" cy="-3" rx="86" ry="11" fill="#000" opacity="0.4" />
              {/* 코디 그림 아래쪽 투명 여백만큼 내려 발이 그림자 위에 닿게 한다. */}
              <image href={`/${outfit.imageRef}`} x="-118" y="-160" width="236" height="172" preserveAspectRatio="xMidYMax meet" />
            </g>
          </g>
        )}

        {/* 관객석과 사진기자: 포즈 순간 플래시가 터진다 */}
        <AudienceRow />
        <Camera flashDelays={showModel ? FLASH_OFFSETS.left.map((offset) => arrive + offset) : []} />
        <Camera flip flashDelays={showModel ? FLASH_OFFSETS.right.map((offset) => arrive + offset) : []} />
      </svg>
    </>
  );
}

/** 기존 런웨이에서 커튼 위에 그리던 LOOK 번호와 화면 전체 플래시. */
export function RunwayForeground({ lookNumber, delayMs, showModel }: {
  lookNumber: number;
  delayMs: number;
  showModel: boolean;
}) {
  const look = String(lookNumber).padStart(2, "0");
  const flashDelay = delayMs + RUNWAY_ARRIVE_MS + FLASH_OFFSETS.left[0];
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden>
      <g style={{ fontFamily: "var(--font-latin)" }}>
        <text x="24" y="76" fill="#c9a35c" fontSize="10" letterSpacing="3.5" fontWeight="600">
          LOOK
        </text>
        <text x="22" y="112" fill="#f2e5c6" fontSize="40" fontWeight="900">
          {look}
        </text>
      </g>
      {showModel && (
        <rect className="runway-flash" style={{ ["--flash-delay" as string]: `${flashDelay}ms` }} width={VIEW_W} height={VIEW_H} fill="#fff" fillOpacity="0.12" />
      )}
    </svg>
  );
}
