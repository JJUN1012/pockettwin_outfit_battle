# PLAN: 커튼이 올라가 걸릴 때 튕김·늘어남을 아주 작게

## 요구 (사용자, 2026-12-11)

주제가 나올 때 커튼이 올라가서 걸리며 튕기는 표현이 너무 크게 늘어나 젤리처럼 보인다. 아주 조금만 늘어나야 한다.

## 원인 (설계자가 확인함)

올라가는 커튼(`rise-to-valance`, 주제 공개와 심사 연출 시작에서 같이 쓴다)이 끝날 때 두 가지가 겹친다.

1. **위치 튕김:** `lib/game/curtain-motion.ts`의 `curtainOffsetPx`에서 커튼이 장식 천 자리를 `0.5rem`(약 8px) 지나쳤다가(84%), `0.22rem`(약 3.5px) 아래로 되돌아온 뒤(92%) 제자리에 걸린다. 화면에는 아랫단(높이 2.1rem)만 보인다. 그래서 이 위아래 왕복이 아랫단이 늘었다 줄어드는 것처럼 보인다.
2. **레이스 늘어남:** `app/game/_components/curtain-cloth.ts`의 `laceStretch()`가 충격의 `depth`에 `0.22`를 곱한다. 그만큼 레이스가 위아래로 늘었다 줄어든다. CSS 대체 천에서는 `curtain-hem-lift`의 `scaleY`와 `curtain-fold-rise`의 `scaleX`가 같은 역할을 한다.

## 설계

### 1. 위치 튕김 줄이기 (`lib/game/curtain-motion.ts`)
- 지나치는 거리 `0.5 * remPx` → `0.12 * remPx`(약 2px), 되돌아오는 거리 `0.22 * remPx` → `0.05 * remPx`(약 1px).
- 시점(84%, 92%)과 곡선(`RISE_PULL`, `RISE_CATCH`, `RISE_SETTLE`)은 그대로 둔다. 걸리는 느낌만 남기고 크기만 줄인다.
- 두 값은 이름 있는 상수(예: `RISE_OVERSHOOT_REM = 0.12`, `RISE_REBOUND_REM = 0.05`)로 빼서 export하고, 함수 위 주석의 수치를 고친다.

### 2. 레이스 늘어남 줄이기 (`app/game/_components/curtain-cloth.ts`)
- `laceStretch()`의 `k.z * 0.22` → `k.z * 0.08`. 레이스가 위아래로 늘었다 줄어드는 폭이 약 1/3로 준다. 옆 흔들림(`sway`)과 주름 깊이(`slack`)는 바꾸지 않는다.

### 3. CSS 대체 천 (`app/globals.css`)
- `curtain-hem-lift`: `scaleY(0.985)` → `scaleY(0.995)`.
- `curtain-fold-rise`: `scaleX(1.03)` → `scaleX(1.01)`, `scaleX(1.0125)` → `scaleX(1.005)`. `skewX`는 그대로 둔다.

### 4. 테스트 (`lib/game/curtain-motion.test.ts`)
- `"rises past the valance, settles back and ends hanging as the valance"` 등 기존 기대값을 새 상수에 맞춘다.
- 새 테스트를 추가한다. 84% 시점 위치가 `valance - RISE_OVERSHOOT_REM * remPx`, 92% 시점이 `valance + RISE_REBOUND_REM * remPx`이고, 진행 전체에서 장식 천 자리와의 차이가 위로 0.12rem, 아래로 0.05rem을 넘지 않는지 확인한다.

## 바꾸지 않는 것
- 커튼 시간(`lib/game/transitions.ts`), 내려오는 커튼(`drop`)의 위치 곡선, 충격(`clothKicksFor`) 값, 옆 흔들림.
- 지난 작업의 고정 장식 천 제거와 lvh 높이 고정.

## 완료 조건
- `npx vitest run --pool=threads`, `npx tsc --noEmit`, `npm run lint` 통과.
- 브라우저를 쓰지 않는다. `public/` 아래에 파일을 만들지 않는다. 커밋하지 않는다.
