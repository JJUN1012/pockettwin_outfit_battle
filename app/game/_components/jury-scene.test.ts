import { describe, expect, it } from "vitest";
import { CURTAIN_BOTTOM, DRAPES_VIEW_W, VALANCE_BOTTOM } from "../../../lib/game/drapes";
import {
  CELL_H,
  CELL_W,
  DESK_END,
  DESK_FRONT,
  HAND,
  LOWERED_OFFSET,
  RAISED_POSE,
  SEATS,
  SIGN_CARD,
  SIGN_CARD_SHADOW_OFFSET,
  SIGN_CARD_STROKE,
  WALL_BOTTOM,
} from "./jury-scene";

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

  it.each(SEATS)("$judgeId's chair, figure and score card stay below the valance and within the viewBox", ({ judgeId, x, y, scale, signFacing }) => {
    const left = x - (CELL_W / 2) * scale;
    const top = y - CELL_H * scale;

    // The chair (including its stroke) and figure fit within the cell below local y=63.
    expect(top + 63 * scale).toBeGreaterThan(VALANCE_BOTTOM);
    expect(left).toBeGreaterThan(0);
    expect(left + CELL_W * scale).toBeLessThan(DRAPES_VIEW_W);

    const [handX, handY] = HAND;
    const [facingX, facingY] = signFacing;
    const pose = RAISED_POSE[judgeId];
    const halfStroke = SIGN_CARD_STROKE / 2;
    const cardXs = [SIGN_CARD.x - halfStroke, SIGN_CARD.x + SIGN_CARD.width + halfStroke];
    const cardYs = [SIGN_CARD.y - halfStroke, SIGN_CARD.y + SIGN_CARD.height + SIGN_CARD_SHADOW_OFFSET];

    // The sign-arm easing peaks at about 1.098, so also check through 110% of the raise.
    for (let step = 0; step <= 110; step++) {
      const progress = step / 100;
      const tilt = (pose.tilt * progress * Math.PI) / 180;
      const offset = LOWERED_OFFSET + (pose.y - LOWERED_OFFSET) * progress;
      for (const cardX of cardXs) {
        for (const cardY of cardYs) {
          const dx = (cardX - handX) * facingX;
          const dy = cardY - handY + (cardX - handX) * facingY;
          const projectedX = left + (handX + dx * Math.cos(tilt) - dy * Math.sin(tilt)) * scale;
          const projectedY = top + (handY + offset + dx * Math.sin(tilt) + dy * Math.cos(tilt)) * scale;
          expect(projectedY).toBeGreaterThan(VALANCE_BOTTOM);
          expect(projectedX).toBeGreaterThan(0);
          expect(projectedX).toBeLessThan(DRAPES_VIEW_W);
        }
      }
    }
  });
});
