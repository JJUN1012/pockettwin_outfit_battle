# PLAN: 긴 주제 이름을 좌우로 흘려 보여 주기 (코디 고르기·심사 연출 HUD)

## 요구 (사용자, 2026-12-11)

코디 고르기(`pick`)와 심사 연출(`reveal`) 화면 위쪽 주제 표시에서, 주제 이름이 칸보다 길면 지금처럼 말줄임(…)으로 자르지 말고 **왼쪽으로 흘러갔다가 멈췄다가 다시 돌아오며** 전체를 읽을 수 있게 한다.

## 현재 상태 (설계자가 확인함)

- 두 화면 모두 `app/game/_components/round-badge.tsx`의 `ThemeHud`를 쓴다.
  - `pick-phase.tsx:109` `<ThemeHud ... />` (밝은 톤)
  - `reveal-phase.tsx:80` `<ThemeHud ... tone="dark" />`
- 주제 글자는 `<span className="truncate font-display text-[0.95rem]">{title}</span>`이고, 부모는 `ui-chip h-9 min-w-0 flex-1` 칩이다. 긴 주제(예: "왕관은 썼는데 반바지는 못 갈아입은 국왕 기자회견", 최대 약 26자)는 모바일 폭에서 잘린다.
- `app/globals.css:71`에 전역 `prefers-reduced-motion` 규칙(CSS 애니메이션 시간을 0.01ms로)이 있다. Web Animations API(`element.animate`)는 이 규칙의 영향을 받지 않으므로 JS에서 직접 확인해야 한다.
- 테스트는 vitest(`npm test`), DOM 환경 없이 순수 함수만 테스트한다(예: `app/game/_components/jury-scene.test.ts`).

## 설계

### 1. 순수 함수: `app/game/_components/theme-marquee.ts` (새 파일)

```ts
export const MARQUEE_HOLD_MS = 1600;      // 양 끝에서 멈춰 있는 시간
export const MARQUEE_SPEED_PX_PER_S = 36; // 흐르는 속도
export const MARQUEE_MIN_TRAVEL_MS = 900; // 아주 조금 넘칠 때도 너무 빨리 움직이지 않도록

export type MarqueeTiming = {
  durationMs: number;          // 한 주기 전체 (멈춤 → 왼쪽으로 → 멈춤 → 오른쪽으로)
  keyframes: Keyframe[];       // element.animate에 그대로 넘길 키프레임
};

/** 넘친 거리(px, 0보다 큼)로 한 주기 키프레임을 만든다. 0 이하면 null(움직이지 않음). */
export function marqueeTiming(overflowPx: number): MarqueeTiming | null;
```

- `overflowPx <= 0`(또는 1px 미만 오차)이면 `null`.
- `travelMs = max(MARQUEE_MIN_TRAVEL_MS, overflowPx / SPEED * 1000)`.
- 한 주기 = `hold + travel + hold + travel`. 키프레임(offset은 0~1):
  1. offset 0: `translateX(0)`
  2. offset hold/T: `translateX(0)` — 시작에서 멈춤
  3. offset (hold+travel)/T: `translateX(-overflowPx)` — 끝까지 이동
  4. offset (2·hold+travel)/T: `translateX(-overflowPx)` — 끝에서 멈춤
  5. offset 1: `translateX(0)` — 처음으로 돌아옴
- 이동 구간 키프레임(2, 4번)에 `easing: "ease-in-out"`을 준다(키프레임의 easing은 그 키프레임에서 다음 키프레임까지 적용된다). 멈춤 구간은 linear.
- offset은 단조 증가, 마지막은 정확히 1.

### 2. 화면: `ThemeHud`의 주제 글자 (`round-badge.tsx`)

- 주제 글자 부분을 새 클라이언트 컴포넌트 `ThemeTitleMarquee`(같은 파일 또는 `theme-marquee.tsx`)로 바꾼다. `round-badge.tsx`가 서버 컴포넌트로 쓰이는 곳이 있으면 `"use client"`는 새 컴포넌트 파일에만 둔다(두 사용처는 모두 클라이언트 컴포넌트 안이다).
- 구조: 바깥 뷰포트 `<span className="relative min-w-0 flex-1 overflow-hidden whitespace-nowrap">`, 안쪽 글자 `<span className="inline-block font-display text-[0.95rem] will-change-transform">{title}</span>`.
- 측정: `overflow = inner.scrollWidth - viewport.clientWidth`. `ResizeObserver`로 뷰포트와 안쪽 글자를 모두 관찰하고, `title`이 바뀔 때와 `document.fonts.ready` 이후에도 다시 잰다(웹폰트가 늦게 적용되면 폭이 바뀐다).
- 넘칠 때만 `inner.animate(keyframes, { duration, iterations: Infinity })`. 다시 재서 값이 바뀌면 기존 애니메이션을 `cancel()`하고 새로 만든다(처음 위치부터 다시 시작). 넘치지 않으면 애니메이션 없음.
- 넘칠 때만 뷰포트 양 끝을 살짝 흐리게 한다: `mask-image: linear-gradient(to right, transparent 0, #000 10px, #000 calc(100% - 14px), transparent 100%)` (`-webkit-mask-image` 함께). 넘치지 않으면 마스크 없음. 상태는 `data-overflow` 속성이나 state로 둔다.
- `prefers-reduced-motion: reduce`이면 움직이지 않는다. 대신 지금처럼 말줄임(`text-overflow: ellipsis`)으로 자른다. `matchMedia`의 `change`도 따라간다.
- 정리: 언마운트·`title` 변경 시 애니메이션 `cancel()`, `ResizeObserver.disconnect()`, `matchMedia` 리스너 해제.
- 접근성: 글자는 그대로 DOM에 한 번만 있으므로 스크린 리더가 전체를 읽는다. 글자를 복제하지 않는다(무한 스크롤 방식 아님).
- 칩 높이(`h-9`)·글꼴·색·`Theme` 라벨은 그대로 둔다. 밝은/어두운 톤 모두 동작해야 한다.

### 3. 테스트: `app/game/_components/theme-marquee.test.ts` (새 파일)

- `marqueeTiming(0)`, `marqueeTiming(-5)`, `marqueeTiming(0.5)` → `null`.
- `marqueeTiming(120)`: offset이 0에서 1까지 단조 증가, 첫/마지막 `translateX(0)`, 3·4번째가 `translateX(-120px)`, `durationMs = 2*HOLD + 2*max(MIN_TRAVEL, 120/SPEED*1000)`.
- 아주 작은 넘침(예: 5px)에서 이동 시간이 `MARQUEE_MIN_TRAVEL_MS`.

## 바꾸지 않는 것

- `ThemeHud`의 props와 두 사용처(`pick-phase.tsx`, `reveal-phase.tsx`)의 호출 방식.
- 주제 공개 화면(`theme-phase.tsx`)의 큰 제목: 이미 여러 줄로 보이므로 손대지 않는다.
- `lib/**`, `data/**`, 서버 코드, 새 npm 패키지 없음.

## 완료 조건

- `npm test`, `npm run lint`, `npx tsc --noEmit` 통과.
- 긴 주제("왕관은 썼는데 반바지는 못 갈아입은 국왕 기자회견")가 모바일 폭(375px)에서 시작 위치에 1.6초 멈춤 → 끝까지 흐름 → 1.6초 멈춤 → 처음으로 돌아옴을 반복한다. 짧은 주제는 움직이지 않고 마스크도 없다.
- 커밋하지 않는다.
