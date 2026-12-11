# PLAN: 무대 커튼 정리 — 겹쳐 보이는 커튼, 모바일 늘어남, 흔들림 절반

## 요구 (사용자, 2026-12-11)

1. 주제 공개 때 올라가는 커튼이 2개처럼 보인다.
2. 모바일로 접속하면 커튼이 늘어났다가 하는 등 불안정해 보인다.
3. 커튼이 너무 과하게 흔들린다. 흔들림을 지금의 절반 정도로 줄인다.

## 원인 (설계자가 확인함)

### 1. 두 겹 커튼
- `theme-phase.tsx`와 `participant-reveal.tsx`(심사 연출)는 `<Screen curtain>`을 써서 `screen.tsx:44`의 고정 장식 천 `.velvet-valance`(z-40)를 화면 위쪽에 늘 그린다.
- 같은 화면에서 `StageCurtain mode="rise-to-valance"`(z-50, 주제는 `theme-phase.tsx:125`, 심사는 `reveal-phase.tsx:96`)가 올라와 **아랫단 레이스가 같은 자리에 멈춘다.** 이 커튼은 화면이 살아 있는 동안 계속 마운트되어 있고, 다 멈추면(CLOTH_SETTLE_MS 뒤) CSS 아랫단(`.stage-curtain-hem`)이 그 자리에 남아 장식 천 역할을 한다.
- 그런데 올라가는 커튼은 `curtainOffsetPx`에서 장식 천 자리를 0.5rem 지나쳤다가 돌아오고, 도착 뒤 1.8초 동안 레이스가 좌우로 흔들린다. 그 사이 밑에 있던 고정 장식 천의 물결이 드러나 **물결 두 줄 = 커튼 두 개**처럼 보인다.

### 2. 모바일 늘어남
- `.stage-curtain`의 높이가 `calc(100% + 2.1rem)`이다. 여기서 100%는 `fixed inset-0` 틀(`stage-curtain.tsx:216`)의 높이다. 모바일 주소창이 들어가고 나오면 이 높이가 바뀐다. 그러면 천 높이가 달라져 `ResizeObserver`가 캔버스 크기를 바꾸고(`fit`), `curtainOffsetPx(…, curtain.offsetHeight, …)`의 목표 위치도 그 프레임에 바뀐다. 그 결과 천 무늬가 위아래로 늘었다 줄고 위치가 튄다.
- 매칭 끝에서 내려앉을 때 생긴 큰 충격(`clothKicksFor` drop 착지 `amp 0.045, depth 0.35`)이 `sharedKicks`로 4초 동안 이어진다. 그래서 주제 화면 커튼까지 크게 출렁이고, 레이스도 위아래로 늘었다 줄어든다(`laceStretch`).

## 설계

### A. 고정 장식 천과 겹치지 않게 (`screen.tsx`, `theme-phase.tsx`, `participant-reveal.tsx`)
- `Screen`에 `valance?: boolean` prop을 추가한다. 기본값은 `curtain`과 같다. `curtain`은 지금처럼 머리줄 위 여백(`pt-[max(2.9rem,…)]`)을 정하고, 고정 `.velvet-valance`는 `curtain && valance`일 때만 그린다.
- 주제 화면(`theme-phase.tsx`)은 `curtain valance={false}`로 쓴다. 올라간 `StageCurtain`이 그 자리의 장식 천이다.
- 심사 연출 화면(`participant-reveal.tsx:206`의 `Screen`)도 `valance={false}`로 쓴다. 이 화면은 항상 `reveal-phase.tsx`의 `StageCurtain` 아래에 마운트된다. 다른 곳에서 `ParticipantReveal`을 쓰면 확인하고 보고한다.
- 동작 줄이기에서도 `StageCurtain`은 바로 끝 위치(장식 천 자리)에 CSS 아랫단을 보여 주므로 고정 장식 천이 없어도 된다. 이 경우를 확인한다.
- 시상대(`podium-phase.tsx`)처럼 올라가는 커튼이 없는 화면은 지금 그대로 둔다.
- 주석(`theme-phase.tsx:93`, `participant-reveal.tsx:205`, `screen.tsx`의 `curtain` 설명)을 새 동작에 맞게 고친다.

### B. 모바일 화면 높이 변화에 커튼 크기 고정 (`globals.css`, `stage-curtain.tsx`)
- `.stage-curtain` 높이를 큰 뷰포트 기준으로 고정한다. 기존 줄은 지원하지 않는 브라우저용으로 남긴다.
  ```css
  height: calc(100% + 2.1rem);
  height: calc(100lvh + 2.1rem);
  ```
  주소창이 들어가고 나와도 천 높이·캔버스 크기·목표 위치가 바뀌지 않는다. 틀은 `overflow-hidden`이라 넘치는 아래쪽은 잘린다. 닫혀 있을 때는 천이 보이는 화면을 항상 다 덮고, 올라가면 아랫단이 틀 맨 위(장식 천 자리)에 온다. `curtainOffsetPx`의 기준(`-높이 + 아랫단`)은 그대로 맞는다.
- `stage-curtain.tsx`의 `ResizeObserver` 콜백은 폭이나 높이가 실제로 바뀌었을 때만 `fit()`·다시 그리기를 한다. 이전 `clientWidth`/`clientHeight`와 같으면 건너뛴다. 캔버스 `width`/`height`를 다시 넣으면 그 프레임 그림이 지워지기 때문이다.
- 파일 위쪽 주석에 "큰 뷰포트(lvh) 기준 높이라 모바일 주소창이 들어가고 나와도 커튼 크기가 바뀌지 않는다"를 추가한다.

### C. 흔들림 절반
지금 값의 0.5배로 줄인다. 모양(주기, 감쇠, 타이밍)은 그대로 둔다.
- `lib/game/curtain-motion.ts` `clothKicksFor`: 모든 `amp`와 `depth`를 0.5배로 바꾼다(drop: 0.012→0.006, 착지 0.045/0.35→0.0225/0.175, rise: −0.014/−0.04→−0.007/−0.02, 걸림 0.008→0.004). `laceStretch`와 `slack`은 `depth`에 비례하므로 함께 절반이 된다.
- `app/game/_components/curtain-cloth.ts` 셰이더 `sway`: 숨쉬기 흔들림 `0.0045`→`0.00225`, `0.0025`→`0.00125`, 잔물결 `uFlutter * 0.014`→`0.007`. `folds`의 `uFlutter * 0.22` 구불거림→`0.11`.
- `clothEnvelope`의 팽팽함(`depth` 0.14/0.1)도 절반(0.07/0.05)으로 줄인다.
- CSS 대체 천(WebGL이 없을 때, `globals.css`): `--fold-sway`를 절반(`stage-curtain.tsx`의 `(1 + (index % 5) * 0.4)` → `0.5 * (…)`)으로 줄인다. `curtain-fold-drop`/`curtain-fold-rise`/`curtain-fold-breathe`의 `scaleX` 늘어남(1.08→1.04, 1.035→1.0175, 1.018→1.009, 1.06→1.03, 1.025→1.0125, 1.005→1.0025)과 `curtain-hem-sway`/`curtain-hem-lift`의 `skewX` 각도와 `scaleY`의 1에서 벗어난 정도도 절반으로 줄인다.
- 주석의 수치가 바뀌면 함께 고친다.

### D. 테스트
- `lib/game/curtain-motion.test.ts`의 기존 기대값을 새 값에 맞춘다. 충격 `amp`/`depth`가 이전 값의 정확히 절반인지 확인하는 테스트를 추가한다(상수 표로 비교).
- 커튼 위치(`curtainOffsetPx`)와 시간 값은 바꾸지 않는다. 그 테스트는 그대로 통과해야 한다.

## 바꾸지 않는 것
- 커튼 시간(`lib/game/transitions.ts`), 오르내리는 위치 곡선(`curtainOffsetPx`, 지나쳤다 걸리는 동작 포함), 소리, 단계 흐름.
- 런웨이·심사석 안의 `ShowValance`(SVG)와 `CurtainBackdrop`.
- `lib/judge/**`, `data/**`, 새 npm 패키지 없음.

## 완료 조건
- `npx vitest run --pool=threads`, `npx tsc --noEmit`, `npm run lint` 통과. (`npm test`의 pretest는 `public/` 이미지를 다시 쓸 수 있으니 vitest를 직접 실행한다.)
- 브라우저를 쓰지 않는다. `public/` 아래에 파일을 만들지 않는다. 커밋하지 않는다.
