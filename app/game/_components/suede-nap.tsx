import { SUEDE_NAP_TILE } from "../../../lib/game/drapes";

// Keep the noise in the tile image so the moving scene only paints a pattern.
const NAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="${SUEDE_NAP_TILE}" height="${SUEDE_NAP_TILE}">
  <filter id="n" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.85 0.55" numOctaves="2" stitchTiles="stitch"/>
    <feColorMatrix type="saturate" values="0"/>
  </filter>
  <rect width="100%" height="100%" filter="url(#n)"/>
</svg>`;

export const SUEDE_NAP_URI = `data:image/svg+xml,${encodeURIComponent(NAP_SVG)}`;

export function SuedeNapPattern({ id, phase = 0 }: { id: string; phase?: number }) {
  return (
    <pattern
      id={id}
      patternUnits="userSpaceOnUse"
      width={SUEDE_NAP_TILE}
      height={SUEDE_NAP_TILE}
      patternTransform={`translate(${phase} 0)`}
    >
      <image href={SUEDE_NAP_URI} width={SUEDE_NAP_TILE} height={SUEDE_NAP_TILE} />
    </pattern>
  );
}
