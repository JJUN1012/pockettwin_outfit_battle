import { describe, expect, it } from "vitest";
import { CURTAIN_BOTTOM, DRAPES_VIEW_W, VALANCE_BOTTOM } from "../../../lib/game/drapes";
import { PADDLE_BOXES, RAISE_SEQUENCE } from "../../../lib/judge-rig/data";
import { chairBox, DESK_FACES, DESK_POLYGONS, figureToScene, SEATS, WALL_BOTTOM } from "./jury-scene";

function mirroredVertices(polygon: string): [number, number][] {
  return polygon.split(" ").map((point) => {
    const [x, y] = point.split(",").map(Number);
    return [DRAPES_VIEW_W - x, y];
  });
}

// Original projection order: x, y, depth, scale, skew x/y, figure left/top/size.
const ORIGINAL_SEAT_POSITIONS = {
  theme: {
    projection: [325.062197, 374.592815, 7.617725, 1.286473, 0.815475, 0.042844, 250.137988, 220.911837, 149.848418],
    backrest: "42.96,381.56",
    cushion: "57.31,386.15 119.26,372.07",
    leg: "110.21,426.66",
  },
  artist: {
    projection: [258.481217, 360.081058, 8.308291, 1.179545, 0.748277, 0.039314, 189.784537, 218.834274, 137.393359],
    backrest: "114.72,365.92",
    cushion: "129.47,369.75 181.32,357.95",
    leg: "173.08,408.05",
  },
  design: {
    projection: [202.118996, 347.796546, 8.998857, 1.089027, 0.69131, 0.036321, 138.694053, 217.124809, 126.849886],
    backrest: "175.10,352.76",
    cushion: "189.93,356.00 233.98,345.98",
    leg: "226.41,392.27",
  },
  story: {
    projection: [153.790657, 337.263071, 9.689423, 1.011412, 0.642403, 0.033751, 94.886016, 215.694747, 117.809281],
    backrest: "226.61,341.54",
    cushion: "241.34,344.31 279.21,335.70",
    leg: "272.21,378.71",
  },
  impact: {
    projection: [111.892752, 328.13115, 10.37999, 0.944124, 0.599959, 0.031521, 56.906955, 214.481528, 109.971594],
    backrest: "271.06,331.85",
    cushion: "285.57,334.25 318.49,326.77",
    leg: "311.99,366.94",
  },
};

describe("jury scene audience", () => {
  it.each([["front", DESK_POLYGONS.front], ["end", DESK_POLYGONS.end]])("keeps the desk %s above the audience", (_, polygon) => {
    const bottom = Math.max(...polygon.split(" ").map((point) => Number(point.split(",")[1])));
    // Highest head center (528) minus its radius (11) and one stroke width (1).
    expect(bottom).toBeLessThan(516);
  });
});

describe("jury scene desk", () => {
  it("joins the desk body at an identical projected corner", () => {
    const front = DESK_POLYGONS.front.split(" ");
    const end = DESK_POLYGONS.end.split(" ");
    expect([front[0], front[3]]).toEqual([end[0], end[3]]);
  });

  it("joins the three visible tabletop faces along shared edges", () => {
    const { top, topEnd, trim } = DESK_FACES;
    expect([top[0], top[1]]).toEqual([trim[3], trim[2]]);
    expect([top[0], top[3]]).toEqual([topEnd[3], topEnd[2]]);
    expect([trim[0], trim[3]]).toEqual([topEnd[0], topEnd[3]]);
  });

  it("aligns the bottom of the overhang with the top of the body", () => {
    const { front, end, trim, topEnd } = DESK_FACES;
    expect([front[3][1], front[2][1]]).toEqual([trim[0][1], trim[1][1]]);
    expect(end[2]).toEqual(topEnd[1]);
  });

  it.each(Object.entries(DESK_POLYGONS))("keeps the mirrored desk %s within the horizontal bounds", (_, polygon) => {
    for (const [x] of mirroredVertices(polygon)) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(DRAPES_VIEW_W - 2);
    }
  });

  it.each(SEATS)("covers the center of $judgeId's figure base within the remaining projection gap", (seat) => {
    const tabletop = mirroredVertices(DESK_POLYGONS.top);
    // At the maximum depth of 1.05 m, the farthest seat still has a 2.34 px gap.
    const maxGap = 2.35;
    // The tabletop is convex. If it contains both endpoints, it covers the entire segment at this height.
    for (const horizontal of [0.2, 0.8]) {
      const [x, bottom] = figureToScene(seat, [horizontal, 1]);
      const y = bottom + maxGap;
      for (const [i, [ax, ay]] of tabletop.entries()) {
        const [bx, by] = tabletop[(i + 1) % tabletop.length];
        expect((bx - ax) * (y - ay) - (by - ay) * (x - ax)).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("jury scene seating", () => {
  it.each(SEATS)("preserves $judgeId's figure, chair and paddle anchors", ({ judgeId, x, y, depth, scale, skew, figure, chair }) => {
    expect({
      projection: [x, y, depth, scale, ...skew, figure.left, figure.top, figure.size].map((value) => Number(value.toFixed(6))),
      backrest: chair.front.split(" ")[0],
      cushion: chair.seatEdge,
      leg: chair.frontLegs[0][0].points.split(" ")[0],
    }).toEqual(ORIGINAL_SEAT_POSITIONS[judgeId]);
  });
});

describe("jury scene chairs", () => {
  it.each([
    { u: 0, wMin: -1.3, wMax: -0.9, yMin: 0, yMax: 0.6, visible: ["left", "front", "top"] },
    { u: -6.5, wMin: -1.3, wMax: -0.9, yMin: 0, yMax: 0.6, visible: ["front", "top"] },
    { u: -8, wMin: 6, wMax: 7, yMin: 0, yMax: 0.6, visible: ["right", "back", "top"] },
    { u: -6.5, wMin: 5, wMax: 6, yMin: 3, yMax: 4, visible: ["bottom"] },
  ])("uses outward normals to show only $visible at u=$u, w=$wMin..$wMax, y=$yMin..$yMax", ({ u, wMin, wMax, yMin, yMax, visible }) => {
    const faces = chairBox(u, -0.4, 0.4, wMin, wMax, yMin, yMax);
    expect(faces.map((face) => face.side)).toEqual(visible);
  });

  it.each(SEATS)("shows part of $judgeId's arch and only one straight side", ({ chair }) => {
    const { rim } = chair;
    expect(rim.slice(1, -1).some((face) => face.visible)).toBe(true);
    expect(rim[0].visible).toBe(true);
    expect(rim.at(-1)?.visible).toBe(false);
  });

  it.each(SEATS)("joins $judgeId's cushion to the backrest and grounds all four legs", ({ chair }) => {
    const top = chair.seat.find((face) => face.side === "top");
    expect(top?.vertices.map(([, y]) => y)).toEqual([0.6, 0.6, 0.6, 0.6]);
    expect(chair.seat.map((face) => face.side)).not.toContain("bottom");
    const backLeft = chair.rim[0].points.split(" ")[3];
    const backRight = chair.rim.at(-1)?.points.split(" ")[2];
    expect(top?.points.split(" ").slice(2)).toEqual([backRight, backLeft]);
    expect(top?.points.split(" ").slice(0, 2).join(" ")).toBe(chair.seatEdge);

    const cushionBottom = Math.min(...chair.seat.flatMap((face) => face.vertices.map(([, y]) => y)));
    expect(cushionBottom).toBe(0.5);
    expect(chair.backLegs).toHaveLength(2);
    expect(chair.frontLegs).toHaveLength(2);
    for (const leg of [...chair.backLegs, ...chair.frontLegs]) {
      const heights = new Set(leg.flatMap((face) => face.vertices.map(([, y]) => y)));
      expect(heights).toEqual(new Set([0, cushionBottom]));
    }
  });
});

describe("jury scene curtain", () => {
  it("meets the floor at the same height as the runway curtain", () => {
    expect(CURTAIN_BOTTOM).toBe(216);
    expect(WALL_BOTTOM).toBe(CURTAIN_BOTTOM);
  });

  it.each(SEATS)("$judgeId's chair and figure stay below the valance and within the viewBox", ({ chair, figure }) => {
    const faces = [...chair.rim, ...chair.seat, ...chair.backLegs.flat(), ...chair.frontLegs.flat()];
    const shapes = [chair.front, chair.inset, chair.seatEdge, ...faces.map((face) => face.points)];
    const vertices = shapes.flatMap((shape) => shape.split(" ").map((point) => point.split(",").map(Number)));
    for (const [x, y] of [...vertices, ...chair.buttons]) {
      const mirroredX = DRAPES_VIEW_W - x;
      expect(y).toBeGreaterThan(VALANCE_BOTTOM);
      expect(mirroredX).toBeGreaterThan(0);
      expect(mirroredX).toBeLessThan(DRAPES_VIEW_W);
    }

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
