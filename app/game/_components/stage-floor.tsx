import { useId } from "react";
import { AUDIENCE_PERIOD, DRAPES_VIEW_H as VIEW_H, DRAPES_VIEW_W as VIEW_W } from "../../../lib/game/drapes";

// 깊이 d 미터의 바닥은 지평선(200)에서 카메라 높이(2.5m) × 초점(700) / d만큼 아래에 있다.
export const FLOOR_LINE_YS = [60, 30, 18, 12, 8, 6].map((d) => 200 + 1750 / d);

export function StageFloor({ top }: { top: number }) {
  const floorId = useId();

  return (
    <g aria-hidden>
      <defs>
        <linearGradient id={floorId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0f0d1d" />
          <stop offset="1" stopColor="#07060f" />
        </linearGradient>
      </defs>
      <rect x={-VIEW_W} y={top} width={3 * VIEW_W} height={VIEW_H - top} fill={`url(#${floorId})`} />
      {FLOOR_LINE_YS.map((y) => (
        <line key={y} x1={-VIEW_W} x2={2 * VIEW_W} y1={y} y2={y} stroke="#fff" strokeOpacity="0.05" strokeWidth="1" />
      ))}
    </g>
  );
}

const AUDIENCE_HEADS = [
  { offset: 0, y: 528 },
  { offset: 33, y: 532 },
  { offset: 67, y: 536 },
];
// k = -2 … 5라서 한 주기만큼 밀려도 x = -100 … 500을 덮는다.
const AUDIENCE_REPEATS = Array.from({ length: 8 }, (_, index) => index - 2);

export function AudienceRow({ phase = 0 }: { phase?: number }) {
  return (
    <g aria-hidden>
      {AUDIENCE_REPEATS.flatMap((k) => AUDIENCE_HEADS.map(({ offset, y }, index) => {
        const x = phase + k * AUDIENCE_PERIOD + offset;
        return (
          <g key={`${k}-${index}`}>
            <ellipse cx={x} cy={y + 22} rx="19" ry="14" fill="#0a0815" />
            <circle cx={x} cy={y} r="11" fill="#0a0815" stroke="#2a2440" strokeOpacity="0.45" strokeWidth="0.8" />
          </g>
        );
      }))}
    </g>
  );
}
