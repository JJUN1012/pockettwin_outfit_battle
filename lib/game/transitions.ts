/*
 * 화면 전환 연출 시간(ms). 화면 컴포넌트가 이 값으로 CSS 애니메이션 시간과 타이머를 함께 정한다.
 * 연출용이라 점수와 저장 상태에는 영향이 없다.
 */

/** 매칭: 8자리가 다 찬 뒤 "매칭 완료!" 표시를 보여 주는 시간. */
export const MATCH_COMPLETE_MS = 1500;

/**
 * 주제 공개: 내려앉은 커튼이 잠시 멈췄다가(hold) 위로 올라가(rise) 위쪽 장식 천 자리에 고정된다.
 * 멈춤을 조금 길게 두어 주제를 늦게 보여 주며 긴장감을 준다(모든 라운드 같다).
 */
export const THEME_CURTAIN_HOLD_MS = 900;
export const THEME_CURTAIN_RISE_MS = 1150;
/** 커튼이 다 열린 뒤 주제를 보여 주는 시간. 끝나면 자동으로 코디 고르기로 넘어간다. */
export const THEME_DISPLAY_MS = 5000;
/** 주제 화면이 오른쪽으로 밀려 나가는 시간과, 코디 고르기 화면이 왼쪽에서 들어오는 시간. */
export const SCREEN_SLIDE_OUT_MS = 380;
export const SCREEN_SLIDE_IN_MS = 420;

/**
 * 커튼이 화면 위에서 내려와 바닥에 살포시 내려앉는 시간. 매칭 완료 뒤, 라운드 사이(결과 → 다음 주제),
 * 심사 시작에서 쓴다. 심사 시작에서는 다 닫힌 뒤 심사를 요청한다.
 */
export const STAGE_CURTAIN_DROP_MS = 1000;
/** 심사 연출 시작: 닫혀 있던 커튼이 잠깐 멈췄다가 위로 올라가 위쪽 장식 천 자리에 딸깍 고정된다(첫 참가자 앞에서 한 번). */
export const STAGE_CURTAIN_OPEN_HOLD_MS = 250;
export const STAGE_CURTAIN_OPEN_RISE_MS = 1150;
export const STAGE_CURTAIN_OPEN_MS = STAGE_CURTAIN_OPEN_HOLD_MS + STAGE_CURTAIN_OPEN_RISE_MS;

/** 라운드 1·2 결과 화면: 이 시간이 지나면 커튼이 내려오고, 다 덮이면 다음 라운드 주제로 넘어간다. */
export const STANDINGS_COUNTDOWN_MS = 10_000;

/** 남은 시간을 초 단위로 올림해 보여 준다(10, 9, …, 1, 0). */
export function remainingSeconds(elapsedMs: number, totalMs: number): number {
  return Math.max(0, Math.ceil((totalMs - Math.max(0, elapsedMs)) / 1000));
}
