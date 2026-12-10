import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { JUDGE_IDS } from "../judge/judges";
import {
  eyeBox,
  framesFor,
  judgeImageSources,
  moodForJudgeScore,
  PADDLE_BOXES,
  RAISE_ANTICIPATION_MS,
  RAISE_DURATION_MS,
  RAISE_SCORE_VISIBLE_MS,
  RAISE_SEQUENCE,
  raiseTimeline,
} from "./data";

describe("judge rig frames", () => {
  it.each(JUDGE_IDS)("%s raises the paddle through 12 frames from rest to raise", (id) => {
    const sequence = RAISE_SEQUENCE[id];
    expect(sequence).toHaveLength(12);
    expect(sequence[0]).toBe("rest");
    expect(sequence.at(-1)).toBe("raise");
    expect(new Set(sequence).size).toBe(sequence.length);
  });

  it.each(JUDGE_IDS)("%s has a paddle box for every frame after rest, and the paddle rises frame by frame", (id) => {
    const centers = RAISE_SEQUENCE[id].slice(1).map((pose) => {
      const box = PADDLE_BOXES[id][pose];
      expect(box, pose).toBeDefined();
      const [x0, y0, x1, y1] = box;
      expect(x0).toBeLessThan(x1);
      expect(y0).toBeLessThan(y1);
      return (y0 + y1) / 2;
    });
    // The overhead frame may sit a hair lower than the one before it (the arm settles), never more than 0.03.
    for (let i = 1; i < centers.length; i++) expect(centers[i]).toBeLessThan(centers[i - 1] + 0.03);
    expect(centers.at(-1)!).toBeLessThan(centers[0] - 0.4);
  });

  it("ships every image the rig loads", () => {
    for (const src of [...judgeImageSources("jury"), ...judgeImageSources("free")]) {
      expect(existsSync(path.join(process.cwd(), "public", src)), src).toBe(true);
    }
  });

  it("uses the free-gaze picture as the free set's rest frame", () => {
    expect(framesFor("free", "theme")).toEqual({ rest: "free", "rest-blink": "free-blink" });
  });

  it("blinks only on the rest and overhead frames", () => {
    for (const id of JUDGE_IDS) {
      expect(eyeBox("jury", id, "rest")).not.toBeNull();
      expect(eyeBox("jury", id, "raise")).not.toBeNull();
      expect(eyeBox("jury", id, "mid")).toBeNull();
      expect(eyeBox("free", id, "rest")).not.toBeNull();
    }
  });
});

describe("raise timeline", () => {
  it.each(JUDGE_IDS)("%s shows each frame in order at about 30 frames per second", (id) => {
    const steps = raiseTimeline(id);
    expect(steps.map(({ pose }) => pose)).toEqual(RAISE_SEQUENCE[id].slice(1));
    for (let i = 1; i < steps.length; i++) {
      const gap = steps[i].at - steps[i - 1].at;
      expect(gap).toBeGreaterThanOrEqual(21);
      // Each crossfade finishes before the next frame starts.
      expect(steps[i].fade).toBeLessThanOrEqual(gap);
    }
    const last = steps.at(-1)!.at;
    expect(last).toBeGreaterThanOrEqual(RAISE_DURATION_MS - 2);
    expect(last).toBeLessThanOrEqual(RAISE_DURATION_MS + 2);
    const fps = (steps.length / last) * 1000;
    expect(fps).toBeGreaterThan(28);
    expect(fps).toBeLessThan(33);
  });
});

describe("score visibility timing", () => {
  it("waits until every judge's numbered raise frame is mostly visible", () => {
    for (const id of JUDGE_IDS) {
      const last = raiseTimeline(id).at(-1)!;
      expect(last.pose).toBe("raise");
      expect(RAISE_SCORE_VISIBLE_MS).toBeGreaterThanOrEqual(RAISE_ANTICIPATION_MS + last.at + last.fade / 2);
    }
    // Not so late that the counter lags the paddle noticeably.
    expect(RAISE_SCORE_VISIBLE_MS).toBeLessThanOrEqual(RAISE_ANTICIPATION_MS + RAISE_DURATION_MS + 40);
  });
});

describe("judge mood", () => {
  it("smiles at high scores and sulks at low ones", () => {
    expect(moodForJudgeScore(100)).toBe("happy");
    expect(moodForJudgeScore(80)).toBe("happy");
    expect(moodForJudgeScore(79)).toBe("neutral");
    expect(moodForJudgeScore(50)).toBe("neutral");
    expect(moodForJudgeScore(49)).toBe("bored");
    expect(moodForJudgeScore(30)).toBe("bored");
    expect(moodForJudgeScore(29)).toBe("angry");
    expect(moodForJudgeScore(0)).toBe("angry");
  });
});
