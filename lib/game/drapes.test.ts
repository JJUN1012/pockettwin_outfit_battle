import { describe, expect, it } from "vitest";
import { CURTAIN_PLEAT_PERIOD, DRAPES_VIEW_H, DRAPES_VIEW_W, valanceSeamPhase, viewBoxCropX } from "./drapes";

describe("curtain frame cropping", () => {
  it.each([
    [270, 540, 65, 10],
    [320, 540, 40, 0],
    [400, 540, 0, 0],
    [600, 540, 0, 0],
  ])("for a %i × %i frame gives crop %i and phase %i", (width, height, crop, phase) => {
    expect(viewBoxCropX(width, height)).toBeCloseTo(crop, 10);
    expect(valanceSeamPhase(width, height)).toBeCloseTo(phase, 10);
  });

  it.each([0, -1, Number.NaN, Infinity, -Infinity])("rejects dimension %s", (dimension) => {
    for (const measure of [viewBoxCropX, valanceSeamPhase]) {
      expect(() => measure(dimension, 540)).toThrow(RangeError);
      expect(() => measure(400, dimension)).toThrow(RangeError);
    }
  });
});

describe("valance seam", () => {
  it.each([0, 3.25, 20, 27.5, 65, 91.75, 139.125])("aligns the next scallop boundary at crop %s", (crop) => {
    const width = 400 - 2 * crop;
    const runwayEdge = 400 - crop;
    const nextBoundary = 20 + 40 * Math.ceil((runwayEdge - 20) / 40);
    const projectedBoundary = crop + (nextBoundary - runwayEdge);
    const phase = valanceSeamPhase(width, 540);
    const juryScallopIndex = (projectedBoundary - 20 - phase) / 40;

    expect(phase).toBeGreaterThanOrEqual(0);
    expect(phase).toBeLessThan(40);
    expect(juryScallopIndex).toBeCloseTo(Math.round(juryScallopIndex), 10);
  });
});

describe("curtain backdrop seam", () => {
  it.each([0, 3.25, 20, 27.5, 65, 91.75, 139.125])("aligns the next pleat boundary at crop %s", (crop) => {
    const width = DRAPES_VIEW_W - 2 * crop;
    const runwayEdge = DRAPES_VIEW_W - crop;
    const nextPleat = Math.ceil(runwayEdge / CURTAIN_PLEAT_PERIOD) * CURTAIN_PLEAT_PERIOD;
    const juryPhase = valanceSeamPhase(width, DRAPES_VIEW_H);
    const projectedPleat = crop + (nextPleat - runwayEdge);
    const juryPleatIndex = (projectedPleat - juryPhase) / CURTAIN_PLEAT_PERIOD;

    expect(juryPleatIndex).toBeCloseTo(Math.round(juryPleatIndex), 10);
  });
});
