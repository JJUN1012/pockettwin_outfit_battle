import { describe, expect, it } from "vitest";
import { CURTAIN_BOTTOM, DRAPES_VIEW_W, VALANCE_BOTTOM } from "../../../lib/game/drapes";
import { PADDLE_BOXES, RAISE_SEQUENCE } from "../../../lib/judge-rig/data";
import { CELL_H, CELL_W, DESK_END, DESK_FRONT, figureToScene, SEATS, WALL_BOTTOM } from "./jury-scene";

describe("jury scene audience", () => {
  it.each([["front", DESK_FRONT], ["end", DESK_END]])("keeps the desk %s above the audience", (_, polygon) => {
    const bottom = Math.max(...polygon.split(" ").map((point) => Number(point.split(",")[1])));
    // Highest head center (528) minus its radius (11) and one stroke width (1).
    expect(bottom).toBeLessThan(516);
  });
});

describe("jury scene curtain", () => {
  it("meets the floor at the same height as the runway curtain", () => {
    expect(CURTAIN_BOTTOM).toBe(216);
    expect(WALL_BOTTOM).toBe(CURTAIN_BOTTOM);
  });

  it.each(SEATS)("$judgeId's chair and figure stay below the valance and within the viewBox", (seat) => {
    const { x, y, scale, figure } = seat;
    const left = x - (CELL_W / 2) * scale;
    const top = y - CELL_H * scale;

    // The chair (including its stroke) fits within the cell below local y=63.
    expect(top + 63 * scale).toBeGreaterThan(VALANCE_BOTTOM);
    expect(left).toBeGreaterThan(0);
    expect(left + CELL_W * scale).toBeLessThan(DRAPES_VIEW_W);
    // The figure canvas (with its padding) stays inside the scene horizontally.
    expect(figure.left).toBeGreaterThan(0);
    expect(figure.left + figure.size).toBeLessThan(DRAPES_VIEW_W);
  });

  it.each(SEATS)("$judgeId's paddle stays below the valance and within the viewBox in every raise frame", (seat) => {
    const [skewX, skewY] = seat.skew;
    // The body can stretch upward a little while the arm swings (squash spring), so keep a small margin.
    const STRETCH_MARGIN = 0.04;
    for (const pose of RAISE_SEQUENCE[seat.judgeId].slice(1)) {
      const [x0, y0, x1, y1] = PADDLE_BOXES[seat.judgeId][pose];
      // The perspective warp acts on the paddle face plus its gold rim (0.03 around the cream face).
      const rect = [x0 - 0.03, y0 - 0.03, x1 + 0.03, y1 + 0.03] as const;
      const cx = (rect[0] + rect[2]) / 2;
      const halfW = (rect[2] - rect[0]) / 2;
      for (const px of [rect[0], rect[2]]) {
        for (const py of [rect[1], rect[3]]) {
          const dx = px - cx;
          const warped = [cx + skewX * dx, rect[3] + (py - rect[3]) * (1 + (0.08 * dx) / halfW) + skewY * dx] as const;
          const [sx, sy] = figureToScene(seat, [warped[0], warped[1] - STRETCH_MARGIN]);
          expect(sy, `${pose} top`).toBeGreaterThan(VALANCE_BOTTOM);
          expect(sx, `${pose} left`).toBeGreaterThan(0);
          expect(sx, `${pose} right`).toBeLessThan(DRAPES_VIEW_W);
        }
      }
    }
  });

  it("narrows the far paddles more than the near ones", () => {
    const byDepth = [...SEATS].sort((a, b) => a.depth - b.depth);
    for (let i = 1; i < byDepth.length; i++) expect(byDepth[i].skew[0]).toBeLessThan(byDepth[i - 1].skew[0]);
    for (const seat of SEATS) expect(seat.skew[0]).toBeGreaterThan(0.5);
  });
});
