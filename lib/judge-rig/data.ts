/*
 * 심사위원 캐릭터 그림(public/judges/*.webp)과 움직임 리그 값. 화면 전용 연출 데이터로 점수와 무관하다.
 *
 * 그림은 512×512 정사각형이고 좌표는 그림 기준 0~1(y는 아래로)이다.
 * - 심사석(jury) 세트: 책상이 향하는 왼쪽 아래를 보는 그림. 팔을 내린 그림(rest)에서 팻말을 머리 위로 든 그림(raise)까지
 *   같은 구도로 그린 12장과, 눈을 감은 그림 2장(rest-blink, raise-blink)이 있다.
 * - 자유 시선(free) 세트: 시작 화면·취소 안내용. 시선이 자유로운 그림 1장과 눈 감은 그림 1장.
 * 그림 생성·분석 과정은 scripts/judges/README.md를 본다.
 */
import { JUDGE_IDS, type JudgeId } from "../judge/judges";

export type Box = readonly [number, number, number, number];
export type JudgeSet = "jury" | "free";

/** 심사위원 대표색(팻말 안쪽 테두리 등). */
export const JUDGE_COLORS: Record<JudgeId, string> = {
  theme: "#4b5bd0",
  artist: "#d0507f",
  design: "#2a9478",
  story: "#7b58c2",
  impact: "#d9922a",
};

/** 크림색 팻말 위 점수 글자색. 바탕 대비 4.5:1 이상. */
export const JUDGE_INK: Record<JudgeId, string> = {
  theme: "#3f4fb8",
  artist: "#b8326f",
  design: "#1a7558",
  story: "#6443b0",
  impact: "#9a5a06",
};

/**
 * 팻말을 드는 동안 지나는 그림 12장(순서대로). 공통 9장에, 심사위원마다 팻말이 가장 많이 움직이는 칸 3곳의
 * 사이 그림("앞-뒤" 이름)을 더했다. 첫 장(rest)은 팔을 내리고 아무것도 들지 않은 그림, 마지막 장(raise)은 머리 위로 든 그림이다.
 */
export const RAISE_SEQUENCE: Record<JudgeId, readonly string[]> = {
  theme: ["rest", "p1", "low", "p3", "p3-mid", "mid", "mid-p5", "p5", "p5-high", "high", "p7", "raise"],
  artist: ["rest", "p1", "low", "p3", "p3-mid", "mid", "mid-p5", "p5", "p5-high", "high", "p7", "raise"],
  design: ["rest", "p1", "low", "low-p3", "p3", "mid", "p5", "p5-high", "high", "high-p7", "p7", "raise"],
  story: ["rest", "p1", "low", "p3", "p3-mid", "mid", "mid-p5", "p5", "p5-high", "high", "p7", "raise"],
  impact: ["rest", "p1", "low", "low-p3", "p3", "p3-mid", "mid", "p5", "high", "high-p7", "p7", "raise"],
};

/** 그림마다 팻말의 빈 크림색 면(자동 검출). 팔을 내린 그림(rest)에는 팻말이 없다. */
export const PADDLE_BOXES: Record<JudgeId, Readonly<Record<string, Box>>> = {
  theme: {
    p1: [0.1016, 0.6914, 0.2773, 0.8594], low: [0.0977, 0.6172, 0.2813, 0.793], p3: [0.1055, 0.5781, 0.2773, 0.7422],
    "p3-mid": [0.0586, 0.4844, 0.2539, 0.6719], mid: [0.0586, 0.4297, 0.2656, 0.6367], "mid-p5": [0.0547, 0.3398, 0.2578, 0.543],
    p5: [0.0938, 0.2773, 0.2969, 0.4727], "p5-high": [0.0781, 0.2031, 0.3008, 0.4219], high: [0.0977, 0.1445, 0.3438, 0.3633],
    p7: [0.1211, 0.0664, 0.375, 0.293], raise: [0.1211, 0.0742, 0.3789, 0.3047],
  },
  artist: {
    p1: [0.1172, 0.7031, 0.2695, 0.8594], low: [0.0898, 0.6055, 0.2617, 0.7695], p3: [0.0938, 0.5195, 0.2578, 0.6758],
    "p3-mid": [0.0742, 0.4219, 0.2461, 0.5859], mid: [0.0664, 0.3633, 0.2617, 0.5703], "mid-p5": [0.0586, 0.3281, 0.2578, 0.5352],
    p5: [0.0938, 0.2305, 0.2969, 0.4453], "p5-high": [0.1055, 0.1914, 0.3164, 0.3945], high: [0.1133, 0.1523, 0.3516, 0.3672],
    p7: [0.1133, 0.0977, 0.3555, 0.3242], raise: [0.1172, 0.1133, 0.3633, 0.3594],
  },
  design: {
    p1: [0.1367, 0.7148, 0.2852, 0.8555], low: [0.1289, 0.6406, 0.2852, 0.7891], "low-p3": [0.1211, 0.5859, 0.2734, 0.7344],
    p3: [0.1367, 0.5508, 0.2891, 0.7031], mid: [0.1055, 0.4023, 0.3008, 0.5938], p5: [0.1172, 0.3438, 0.2969, 0.5195],
    "p5-high": [0.1523, 0.2461, 0.3359, 0.4141], high: [0.1953, 0.1523, 0.4219, 0.3359], "high-p7": [0.1719, 0.0977, 0.4219, 0.3047],
    p7: [0.1953, 0.0703, 0.4375, 0.2695], raise: [0.207, 0.0625, 0.4531, 0.2773],
  },
  story: {
    p1: [0.125, 0.6953, 0.3047, 0.8555], low: [0.0898, 0.5938, 0.2852, 0.7695], p3: [0.0859, 0.5117, 0.2734, 0.6914],
    "p3-mid": [0.0703, 0.418, 0.2695, 0.6094], mid: [0.0781, 0.3711, 0.2852, 0.5625], "mid-p5": [0.0742, 0.3281, 0.2813, 0.5313],
    p5: [0.1172, 0.2578, 0.3242, 0.4414], "p5-high": [0.1055, 0.1797, 0.3281, 0.3867], high: [0.1367, 0.1523, 0.3672, 0.3477],
    p7: [0.1367, 0.0938, 0.3828, 0.3008], raise: [0.1484, 0.0977, 0.3906, 0.3164],
  },
  impact: {
    p1: [0.0859, 0.7148, 0.2617, 0.8672], low: [0.0859, 0.625, 0.2578, 0.7734], "low-p3": [0.0586, 0.5313, 0.2305, 0.6914],
    p3: [0.0625, 0.5039, 0.2383, 0.6641], "p3-mid": [0.0469, 0.3516, 0.2578, 0.5469], mid: [0.0508, 0.2969, 0.3047, 0.5313],
    p5: [0.082, 0.2344, 0.3398, 0.4375], high: [0.0898, 0.2148, 0.3594, 0.4102], "high-p7": [0.0938, 0.125, 0.3945, 0.3477],
    p7: [0.1016, 0.0938, 0.4141, 0.3203], raise: [0.1016, 0.0977, 0.4258, 0.3438],
  },
};

/** 얼굴·머리 움직임 값. head: 얼굴 가운데, headR: 얼굴 반지름, neck: 목 높이, hair: 머리카락 흔들림 세기, period: 숨쉬기 주기(초). */
export type Rig = { head: readonly [number, number]; headR: readonly [number, number]; neck: number; hair: number; period: number };

const JURY_RIG: Record<JudgeId, Rig> = {
  theme: { head: [0.52, 0.52], headR: [0.3, 0.26], neck: 0.75, hair: 0.25, period: 3.4 },
  artist: { head: [0.5, 0.5], headR: [0.33, 0.27], neck: 0.74, hair: 1.0, period: 3.7 },
  design: { head: [0.52, 0.5], headR: [0.31, 0.27], neck: 0.74, hair: 0.45, period: 3.2 },
  story: { head: [0.5, 0.51], headR: [0.33, 0.27], neck: 0.74, hair: 1.0, period: 3.9 },
  impact: { head: [0.53, 0.5], headR: [0.32, 0.27], neck: 0.74, hair: 0.8, period: 3.0 },
};

/** 눈 영역: 눈 감은 그림과 원본의 차이가 몰린 곳(자동 검출). 이 영역만 눈 감은 그림으로 바꿔 깜빡인다. */
const EYES_JURY: Record<JudgeId, { rest: Box; raise: Box }> = {
  theme: { rest: [0.344, 0.578, 0.609, 0.703], raise: [0.344, 0.578, 0.609, 0.703] },
  artist: { rest: [0.328, 0.563, 0.578, 0.703], raise: [0.313, 0.563, 0.594, 0.703] },
  design: { rest: [0.344, 0.547, 0.641, 0.734], raise: [0.359, 0.547, 0.641, 0.688] },
  story: { rest: [0.359, 0.531, 0.641, 0.719], raise: [0.359, 0.531, 0.656, 0.703] },
  impact: { rest: [0.297, 0.547, 0.578, 0.703], raise: [0.297, 0.578, 0.594, 0.719] },
};
const EYES_FREE: Record<JudgeId, Box> = {
  theme: [0.391, 0.375, 0.734, 0.516],
  artist: [0.313, 0.453, 0.594, 0.563],
  design: [0.328, 0.453, 0.656, 0.547],
  story: [0.45, 0.41, 0.72, 0.54],
  impact: [0.25, 0.406, 0.609, 0.578],
};
export const EYE_MARGIN = 0.025;

/** 세트별 리그 값. 자유 시선 그림은 눈 영역에서 얼굴 가운데·크기·목 높이를 어림한다. */
export function rigFor(set: JudgeSet, id: JudgeId): Rig {
  if (set === "jury") return JURY_RIG[id];
  const [x0, y0, x1, y1] = EYES_FREE[id];
  const w = x1 - x0;
  return { ...JURY_RIG[id], head: [(x0 + x1) / 2, (y0 + y1) / 2 - 0.02], headR: [w * 1.3, w * 1.0], neck: y1 + 0.09 };
}

/** 그 그림에서 깜빡일 눈 영역(여백 포함). 팔을 올리는 사이 그림에서는 깜빡이지 않는다. */
export function eyeBox(set: JudgeSet, id: JudgeId, pose: string): Box | null {
  const box = set === "free" ? (pose === "rest" ? EYES_FREE[id] : null) : pose === "rest" || pose === "raise" ? EYES_JURY[id][pose] : null;
  return box && [box[0] - EYE_MARGIN, box[1] - EYE_MARGIN, box[2] + EYE_MARGIN, box[3] + EYE_MARGIN];
}

/** 그림 이름 → 파일 이름. 자유 시선 세트는 rest 자리에 free 그림을 쓴다. */
export function framesFor(set: JudgeSet, id: JudgeId): Record<string, string> {
  if (set === "free") return { rest: "free", "rest-blink": "free-blink" };
  return Object.fromEntries([...RAISE_SEQUENCE[id], "rest-blink", "raise-blink"].map((pose) => [pose, pose]));
}

export function judgeImageSrc(id: JudgeId, file: string): string {
  return `/judges/${id}-${file}.webp`;
}

/** 세트 전체 그림 주소(미리 불러오기용). */
export function judgeImageSources(set: JudgeSet): string[] {
  return JUDGE_IDS.flatMap((id) => Object.values(framesFor(set, id)).map((file) => judgeImageSrc(id, file)));
}

export type TimelineStep = { pose: string; at: number; fade: number };

/** 팻말 들기: 예비 동작(살짝 움츠림) 시간. 이 뒤에 팔이 올라가기 시작한다. */
export const RAISE_ANTICIPATION_MS = 150;
/** 팔이 내림에서 머리 위까지 올라가는 시간. 12장을 이 시간 동안 지나 평균 초당 약 30장이 된다. */
export const RAISE_DURATION_MS = 360;
const RAISE_MIN_GAP_MS = 22;
/** 팻말을 내릴 때 그림 사이 간격. */
export const LOWER_STEP_MS = 33;

/**
 * 들기 그림(rest 다음 장부터 raise까지)을 보여 줄 시각(ms, 예비 동작 뒤 기준)과 앞 그림과 섞는 시간.
 * 그림마다 팻말이 움직인 거리가 고르지 않으므로 팻말 중심 높이를 기준으로, 등속과 사인 가감속을 반씩 섞은
 * '조금 천천히 출발 → 일정하게 → 조금 천천히 멈춤' 곡선에 맞춰 시각을 정한다.
 */
export function raiseTimeline(id: JudgeId): TimelineStep[] {
  const poses = RAISE_SEQUENCE[id].slice(1);
  const y = poses.map((pose) => {
    const box = PADDLE_BOXES[id][pose];
    return (box[1] + box[3]) / 2;
  });
  // 팔 내림 그림에는 팻말이 없으므로 첫 칸(내림 → 들기 시작)은 나머지 칸의 평균 거리로 본다.
  const gaps = y.slice(1).map((value, i) => Math.max(0.02, y[i] - value));
  gaps.unshift(gaps.reduce((a, b) => a + b, 0) / gaps.length);
  const dist = [0];
  for (const gap of gaps) dist.push(dist[dist.length - 1] + gap);
  const total = dist[dist.length - 1];
  let prev = -RAISE_MIN_GAP_MS;
  return poses.map((pose, i) => {
    const d = dist[i + 1] / total;
    let at = RAISE_DURATION_MS * (0.5 * d + (0.5 * Math.acos(1 - 2 * d)) / Math.PI);
    at = Math.max(at, prev + RAISE_MIN_GAP_MS);
    const fade = Math.round(Math.min(32, (at - prev) * 0.85));
    prev = at;
    return { pose, at: Math.round(at), fade };
  });
}

/**
 * 팻말 들기를 시작한 뒤 점수가 적힌 마지막 그림(raise)이 화면에 절반 이상 보이기까지 걸리는 시간(심사위원 중 가장 긴 값).
 * 점수는 마지막 그림에만 그려지므로, 화면은 이 시간이 지난 뒤 카운터에 점수를 더한다(동작 줄이기에서는 바로 든다).
 */
export const RAISE_SCORE_VISIBLE_MS =
  RAISE_ANTICIPATION_MS +
  Math.max(
    ...JUDGE_IDS.map((id) => {
      const last = raiseTimeline(id).at(-1)!;
      return last.at + Math.ceil(last.fade / 2);
    }),
  );

/**
 * 팻말 점수(0~100)에 따른 심사위원 표정. 새 그림 없이 리그가 표정을 살짝 바꾼다(연출 전용).
 * - happy: 볼이 발그레해지고 몇 번 들썩인다.
 * - neutral: 그대로.
 * - bored: 눈꺼풀이 반쯤 내려오고 고개가 처진다.
 * - angry: 얼굴이 살짝 붉어지고 고개를 젓는다. 머리 옆에 화난 표시.
 */
export type JudgeMood = "happy" | "neutral" | "bored" | "angry";
export const HAPPY_SCORE = 80;
export const NEUTRAL_SCORE = 50;
export const BORED_SCORE = 30;

export function moodForJudgeScore(score: number): JudgeMood {
  if (score >= HAPPY_SCORE) return "happy";
  if (score >= NEUTRAL_SCORE) return "neutral";
  if (score >= BORED_SCORE) return "bored";
  return "angry";
}
