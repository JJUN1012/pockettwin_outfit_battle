export const DRAPES_VIEW_W = 400;
export const DRAPES_VIEW_H = 540;
export const CURTAIN_BOTTOM = 216;
export const CURTAIN_PLEAT_PERIOD = 40;
export const VALANCE_PERIOD = CURTAIN_PLEAT_PERIOD;
export const VALANCE_BOTTOM = 54;

export function viewBoxCropX(frameW: number, frameH: number): number {
  if (!Number.isFinite(frameW) || !Number.isFinite(frameH) || frameW <= 0 || frameH <= 0) {
    throw new RangeError("Curtain frame dimensions must be positive and finite.");
  }

  // At the height-based slice scale, any remaining viewBox width is cropped equally on both sides.
  const widthAtHeightScale = (frameW / frameH) * DRAPES_VIEW_H;
  return Math.max(0, (DRAPES_VIEW_W - widthAtHeightScale) / 2);
}

export function valanceSeamPhase(frameW: number, frameH: number): number {
  return (2 * viewBoxCropX(frameW, frameH)) % VALANCE_PERIOD;
}
