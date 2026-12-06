import { useId } from "react";
import { CURTAIN_PLEAT_PERIOD, DRAPES_VIEW_H, DRAPES_VIEW_W, VALANCE_BOTTOM, VALANCE_PERIOD } from "../../../lib/game/drapes";

export function CurtainBackdrop({ bottom, phase = 0 }: { bottom: number; phase?: number }) {
  const id = useId();
  const foldId = `${id}-fold`;
  const pleatsId = `${id}-pleats`;
  const shadeId = `${id}-shade`;

  return (
    <g aria-hidden>
      <defs>
        <linearGradient id={foldId}>
          <stop offset="0" stopColor="#3a0a17" />
          <stop offset="0.18" stopColor="#4c1021" />
          <stop offset="0.43" stopColor="#7d1a33" />
          <stop offset="0.62" stopColor="#611227" />
          <stop offset="0.88" stopColor="#410b1a" />
          <stop offset="1" stopColor="#3a0a17" />
        </linearGradient>
        <pattern
          id={pleatsId}
          patternUnits="userSpaceOnUse"
          width={CURTAIN_PLEAT_PERIOD}
          height={bottom}
          patternTransform={`translate(${phase} 0)`}
        >
          <rect width={CURTAIN_PLEAT_PERIOD} height={bottom} fill={`url(#${foldId})`} />
        </pattern>
        <linearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#080610" stopOpacity="0.72" />
          <stop offset="0.34" stopColor="#080610" stopOpacity="0.18" />
          <stop offset="0.65" stopColor="#080610" stopOpacity="0.27" />
          <stop offset="1" stopColor="#080610" stopOpacity="0.65" />
        </linearGradient>
      </defs>
      <rect width={DRAPES_VIEW_W} height={bottom} fill={`url(#${pleatsId})`} />
      <rect width={DRAPES_VIEW_W} height={bottom} fill={`url(#${shadeId})`} />
      <rect y={bottom - 6} width={DRAPES_VIEW_W} height="6" fill="#080610" fillOpacity="0.42" />
    </g>
  );
}

function Valance({ velvet, phase = 0 }: { velvet: string; phase?: number }) {
  const clipId = useId();
  const halfPeriod = VALANCE_PERIOD / 2;
  // 물결은 -60 ~ 460까지 그려 오른쪽으로 최대 한 주기 옮겨도 화면을 덮는다.
  const right = DRAPES_VIEW_W + VALANCE_PERIOD + halfPeriod + phase;
  const scallops = Array.from({ length: 13 }, (_, index) => {
    const x = right - index * VALANCE_PERIOD;
    return `Q${x - halfPeriod} ${VALANCE_BOTTOM} ${x - VALANCE_PERIOD} 32`;
  }).join(" ");
  return (
    <g style={{ filter: "drop-shadow(0 4px 4px rgba(0,0,0,0.5))" }}>
      <clipPath id={clipId}>
        <path d={`M${phase - VALANCE_PERIOD - halfPeriod} 0 H${right} V32 ${scallops} Z`} />
      </clipPath>
      {/* 물결 위치와 상관없이 원래 -20 ~ 420 범위에 그라디언트를 칠한다. */}
      <rect x={-halfPeriod} width={DRAPES_VIEW_W + VALANCE_PERIOD} height={VALANCE_BOTTOM} fill={velvet} clipPath={`url(#${clipId})`} />
      <path d="M0 22 H400" stroke="#c9a35c" strokeWidth="1.6" strokeOpacity="0.85" />
      <path d="M0 26 H400" stroke="#c9a35c" strokeWidth="0.6" strokeOpacity="0.5" strokeDasharray="1.5 3" />
    </g>
  );
}

export function ShowValance({ phase = 0 }: { phase?: number }) {
  const velvetId = useId();
  const velvet = `url(#${velvetId})`;
  return (
    <svg
      viewBox={`0 0 ${DRAPES_VIEW_W} ${DRAPES_VIEW_H}`}
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
    >
      <defs>
        <linearGradient id={velvetId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5e0f22" />
          <stop offset="0.5" stopColor="#9b2340" />
          <stop offset="1" stopColor="#6a1328" />
        </linearGradient>
      </defs>
      <Valance velvet={velvet} phase={phase} />
    </svg>
  );
}
