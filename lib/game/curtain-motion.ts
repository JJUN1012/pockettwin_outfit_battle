/*
 * 무대 커튼 천의 움직임 계획(연출 전용, 화면 시간 ms = performance.now()).
 * - curtainOffsetPx: 커튼 전체가 오르내리는 위치. 화면이 매 프레임 이 값을 화면 픽셀에 맞춰(snapToDevicePixel) 놓는다.
 * - kick: 천의 아래쪽이 한 번 흔들리게 하는 충격(떨어지기 시작·내려앉음·끌어올림·걸림). 위는 봉에 걸려 고정되고
 *   아래로 갈수록 늦게·크게 흔들린다(셰이더가 높이별 지연을 준다). 화면이 바뀌어 커튼이 새로 그려져도 이어지도록
 *   절대 시각으로 저장한다.
 * - envelope: 움직이는 동안 천이 팽팽해지고(주름이 얕아짐) 잔물결이 인다.
 */
export type ClothMode = "rise-to-valance" | "drop" | "closed";
/** at: 충격 시각(ms), amp: 아래 끝의 옆 흔들림(천 폭에 대한 비율), depth: 주름이 깊어지는 정도(느슨해짐). */
export type ClothKick = { at: number; amp: number; depth: number };

export const MAX_CLOTH_KICKS = 4;
export const CLOTH_KICK_LIFETIME_MS = 4000;
/** 내려오는 커튼이 바닥에 닿는 시점(전체 시간 비율). */
export const DROP_LANDING_AT = 0.8;
export const RISE_OVERSHOOT_REM = 0.12;
export const RISE_REBOUND_REM = 0.05;
/** 올라간 뒤 천이 다 멈췄다고 보는 시간. 이후에는 천을 그리지 않는다(아랫단만 화면에 남는다). */
export const CLOTH_SETTLE_MS = 1800;

export function clothKicksFor(mode: ClothMode, startAt: number, endAt: number): ClothKick[] {
  const duration = endAt - startAt;
  if (mode === "closed" || duration <= 0) return [];
  if (mode === "drop") {
    return [
      // 떨어지기 시작하면 아랫자락이 살짝 뒤처진다.
      { at: startAt + duration * 0.15, amp: 0.006, depth: 0 },
      // 바닥에 닿으면 아랫자락이 계속 내려가려다 느슨해지며 크게 출렁인다.
      { at: startAt + duration * DROP_LANDING_AT, amp: 0.0225, depth: 0.175 },
    ];
  }
  return [
    // 끌어올리는 속도가 붙을 때 아랫자락이 살짝 뒤처져 끌려간다(올라가기 시작하는 순간에 툭 흔들지 않는다).
    { at: startAt + duration * 0.2, amp: -0.007, depth: -0.02 },
    // 장식 천 자리에 걸리며 한 번 더 흔들린다.
    { at: endAt, amp: 0.004, depth: 0 },
  ];
}

/** 지난 충격을 버리고 새 충격을 더한다. 같은 충격(개발 모드에서 두 번 마운트 등)은 한 번만 넣는다. */
export function mergeClothKicks(existing: readonly ClothKick[], added: readonly ClothKick[], now: number): ClothKick[] {
  const live = existing.filter((kick) => now - kick.at < CLOTH_KICK_LIFETIME_MS);
  for (const kick of added) {
    const duplicate = live.some((other) => other.amp === kick.amp && other.depth === kick.depth && Math.abs(other.at - kick.at) < 120);
    if (!duplicate) live.push(kick);
  }
  return live.sort((a, b) => a.at - b.at).slice(-MAX_CLOTH_KICKS);
}

/** 취소된 커튼 움직임(화면을 떠남 등)의 아직 오지 않은 충격을 지운다. 이미 지난 충격은 다음 커튼이 이어받도록 남긴다. */
export function removeFutureClothKicks(existing: readonly ClothKick[], cancelled: readonly ClothKick[], now: number): ClothKick[] {
  return existing.filter(
    (kick) => kick.at <= now || !cancelled.some((other) => other.amp === kick.amp && other.depth === kick.depth && Math.abs(other.at - kick.at) < 120),
  );
}

/** 움직이는 동안의 잔물결(flutter 0~1)과 주름 깊이 배율(depth, 1이 보통). 움직이지 않을 때는 0과 1. */
export function clothEnvelope(mode: ClothMode, now: number, startAt: number, endAt: number): { flutter: number; depth: number } {
  if (mode === "closed" || endAt <= startAt || now <= startAt || now >= endAt) return { flutter: 0, depth: 1 };
  const progress = (now - startAt) / (endAt - startAt);
  // sin²: 시작과 끝에서 기울기가 0이라 잔물결·팽팽함이 갑자기 켜지거나 꺼지지 않는다.
  if (mode === "drop") {
    // 떨어지는 동안(바닥에 닿기 전까지)만 팽팽하고 잔물결이 인다.
    const envelope = progress < DROP_LANDING_AT ? Math.sin((Math.PI * progress) / DROP_LANDING_AT) ** 2 : 0;
    return { flutter: envelope, depth: 1 - 0.07 * envelope };
  }
  // 올라갈 때는 천이 위로 당겨지며 조금만 팽팽해지고 잔물결도 약하다.
  const envelope = Math.sin(Math.PI * progress) ** 2;
  return { flutter: 0.5 * envelope, depth: 1 - 0.05 * envelope };
}

/**
 * 흔들림 세기(1 = 그대로). 올라가 장식 천이 된 커튼은 CLOTH_SETTLE_MS 동안 흔들림이 부드럽게 0으로 줄어,
 * 천 그리기를 멈추고 CSS 아랫단으로 바뀌는 순간 레이스가 정확히 제자리에 있다(튀지 않는다).
 */
export function clothCalm(mode: ClothMode, now: number, endAt: number): number {
  if (mode !== "rise-to-valance" || now <= endAt) return 1;
  const t = Math.min(1, (now - endAt) / CLOTH_SETTLE_MS);
  return 1 - t * t * (3 - 2 * t);
}

/** 올라가 장식 천이 된 커튼은 흔들림이 끝나면 천을 더 그리지 않는다. */
export function clothSettled(mode: ClothMode, now: number, endAt: number): boolean {
  return mode === "rise-to-valance" && now >= endAt + CLOTH_SETTLE_MS;
}

/**
 * 캔버스 픽셀 밀도. 화면 픽셀과 1:1(밀도 2까지)로, 그보다 촘촘한 화면은 정확히 1/2, 1/3로 그린다.
 * 캔버스를 정수가 아닌 배율(예: 1.25로 그려 밀도 2 화면에 1.6배)로 늘린 채 커튼이 1픽셀보다 작게 움직이면,
 * 늘릴 때 섞이는 비율이 픽셀마다 달라 매 프레임 바뀌므로 주름 경계가 자글자글 끓어 보인다(지직거림).
 */
export function clothPixelRatio(devicePixelRatio: number) {
  const dpr = Math.max(1, devicePixelRatio);
  return dpr / Math.ceil(dpr / 2);
}

/** CSS cubic-bezier(x1, y1, x2, y2)와 같은 곡선. x(시간 비율)를 받아 y(진행 비율)를 돌려준다. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x;
      if (Math.abs(error) < 1e-6) return sampleY(t);
      const slope = slopeX(t);
      if (Math.abs(slope) < 1e-6) break;
      t -= error / slope;
    }
    // 뉴턴법이 잘 안 될 때(기울기가 0에 가까울 때)는 이분법.
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 40; i++) {
      const value = sampleX(t);
      if (Math.abs(value - x) < 1e-6) break;
      if (value < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sampleY(t);
  };
}

const DROP_EASE = cubicBezier(0.42, 0, 0.82, 0.6);
const RISE_PULL = cubicBezier(0.5, 0, 0.85, 0.4);
const RISE_CATCH = cubicBezier(0.2, 0.8, 0.4, 1);
const RISE_SETTLE = cubicBezier(0.4, 0, 0.6, 1);

function lerp(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

/**
 * 커튼 전체의 세로 위치(px, translateY). progress는 움직임 시간 비율(0~1), heightPx는 커튼 요소 높이(천 + 아랫단),
 * remPx는 1rem 크기, hemPx는 아랫단 높이.
 * - drop: 화면 위 밖(-높이 - 1rem)에서 점점 빨라지며 떨어져 80%에 바닥(0)에 닿고 그대로 멈춘다.
 *   위로 되튀지 않는다(되튀면 화면 아래 밖에 숨은 아랫단이 보인다). 충격은 천이 출렁이는 것으로 보여 준다.
 * - rise-to-valance: 무거운 천을 끌어올리듯 천천히 출발해 빨라지고(84%에 장식 천 자리를 0.12rem 지나침),
 *   92%에 0.05rem 아래로 되돌아왔다가 장식 천 자리(-높이 + 아랫단)에 딸깍 걸린다.
 */
export function curtainOffsetPx(mode: Exclude<ClothMode, "closed">, progress: number, heightPx: number, remPx: number, hemPx: number) {
  const p = Math.min(1, Math.max(0, progress));
  if (mode === "drop") {
    const top = -heightPx - remPx;
    return p >= DROP_LANDING_AT ? 0 : lerp(top, 0, DROP_EASE(p / DROP_LANDING_AT));
  }
  const valance = -heightPx + hemPx;
  const over = valance - RISE_OVERSHOOT_REM * remPx;
  const back = valance + RISE_REBOUND_REM * remPx;
  if (p < 0.84) return lerp(0, over, RISE_PULL(p / 0.84));
  if (p < 0.92) return lerp(over, back, RISE_CATCH((p - 0.84) / 0.08));
  return lerp(back, valance, RISE_SETTLE((p - 0.92) / 0.08));
}

/**
 * 위치를 화면 픽셀 경계에 맞춘다. 커튼이 픽셀 사이(예: 412.37px)에 놓이면 브라우저가 천 그림 전체를 이웃 픽셀과
 * 섞어 다시 그리는데, 섞는 비율이 매 프레임 바뀌어 선명했다 흐렸다 하며 천 전체가 지직거려 보인다.
 */
export function snapToDevicePixel(value: number, devicePixelRatio: number) {
  const dpr = devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.round(value * dpr) / dpr;
}
