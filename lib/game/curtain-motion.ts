/*
 * 무대 커튼 천의 움직임 계획(연출 전용, 화면 시간 ms = performance.now()).
 * 커튼 전체가 오르내리는 위치는 CSS 애니메이션이 맡고, 여기서는 그동안 천이 어떻게 흔들리는지만 정한다.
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
/** 내려오는 커튼이 바닥에 닿는 시점(전체 시간 비율). globals.css curtain-drop 키프레임과 같다. */
export const DROP_LANDING_AT = 0.8;
/** 올라간 뒤 천이 다 멈췄다고 보는 시간. 이후에는 천을 그리지 않는다(아랫단만 화면에 남는다). */
export const CLOTH_SETTLE_MS = 1800;

export function clothKicksFor(mode: ClothMode, startAt: number, endAt: number): ClothKick[] {
  const duration = endAt - startAt;
  if (mode === "closed" || duration <= 0) return [];
  if (mode === "drop") {
    return [
      // 떨어지기 시작하면 아랫자락이 살짝 뒤처진다.
      { at: startAt + duration * 0.15, amp: 0.012, depth: 0 },
      // 바닥에 닿으면 아랫자락이 계속 내려가려다 느슨해지며 크게 출렁인다.
      { at: startAt + duration * DROP_LANDING_AT, amp: 0.045, depth: 0.35 },
    ];
  }
  return [
    // 끌어올리는 속도가 붙을 때 아랫자락이 살짝 뒤처져 끌려간다(올라가기 시작하는 순간에 툭 흔들지 않는다).
    { at: startAt + duration * 0.2, amp: -0.014, depth: -0.04 },
    // 장식 천 자리에 걸리며 한 번 더 흔들린다.
    { at: endAt, amp: 0.008, depth: 0 },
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
    return { flutter: envelope, depth: 1 - 0.14 * envelope };
  }
  // 올라갈 때는 천이 위로 당겨지며 조금만 팽팽해지고 잔물결도 약하다.
  const envelope = Math.sin(Math.PI * progress) ** 2;
  return { flutter: 0.5 * envelope, depth: 1 - 0.1 * envelope };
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
