export const DRAPES_VIEW_W = 400;
export const DRAPES_VIEW_H = 540;
export const CURTAIN_BOTTOM = 216;
export const CURTAIN_PLEAT_PERIOD = 40;
export const SUEDE_NAP_TILE = 200;
export const VALANCE_PERIOD = CURTAIN_PLEAT_PERIOD;
export const VALANCE_BOTTOM = 54;
export const AUDIENCE_PERIOD = 100;

export function viewBoxCropX(frameW: number, frameH: number): number {
  if (!Number.isFinite(frameW) || !Number.isFinite(frameH) || frameW <= 0 || frameH <= 0) {
    throw new RangeError("Curtain frame dimensions must be positive and finite.");
  }

  // At the height-based slice scale, any remaining viewBox width is cropped equally on both sides.
  const widthAtHeightScale = (frameW / frameH) * DRAPES_VIEW_H;
  return Math.max(0, (DRAPES_VIEW_W - widthAtHeightScale) / 2);
}

export function seamPhase(frameW: number, frameH: number, period: number): number {
  if (!Number.isFinite(period) || period <= 0 || DRAPES_VIEW_W % period !== 0) {
    throw new RangeError("The seam period must be positive, finite, and divide the viewBox width.");
  }

  // The right edge of the runway and the left edge of the jury panel each lose one crop width.
  return (2 * viewBoxCropX(frameW, frameH)) % period;
}

export function valanceSeamPhase(frameW: number, frameH: number): number {
  return seamPhase(frameW, frameH, VALANCE_PERIOD);
}
