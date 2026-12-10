# PLAN: 볼륨 슬라이더와 실제 천 같은 무대 커튼

먼저 `CLAUDE.md`(특히 "화면 구현 가이드"와 연출 규칙 6 동작 줄이기), `AGENTS.md`를 읽는다. Next.js 16 API는 `node_modules/next/dist/docs/`를 확인한다.

**공통 제약**

- 이 작업에서 고칠 수 있는 파일은 아래 "바꿀 파일"에 적힌 것뿐이다. 다른 사람이 같은 시각에 채팅·심사위원 표정 기능을 만들고 있으므로 `participant-reveal.tsx`, `reveal-phase.tsx`, `game-app.tsx`, `matching-phase.tsx`, `judge-rig/*`, `jury-scene.tsx`, `lib/judge-rig/*`, `data/*`, `lib/game/*`는 건드리지 않는다.
- `app/globals.css`는 "무대 커튼 (화면 전환)" 절(`.stage-curtain*`, `@keyframes curtain-*`)만 고치거나 그 바로 뒤에 새 규칙을 더한다. 다른 절은 건드리지 않는다.
- 새 npm 패키지를 추가하지 않는다. 외부 이미지·폰트를 내려받지 않는다. 그림은 CSS/인라인 SVG로 직접 그린다.
- 어떤 경우에도 유료 API(OpenAI API 키 등)를 호출하는 명령을 실행하지 않는다.
- 커밋하지 않는다.

## 1. 소리 버튼 → 세로 볼륨 슬라이더

지금 화면 오른쪽 위 `SoundToggle`(`app/game/_components/sound.tsx`)은 누르면 바로 음소거를 켜고 끈다. 이것을 **누르면 버튼 바로 아래에 세로 볼륨 칸이 펼쳐지는** 방식으로 바꾼다.

### 1-1. 엔진 (`lib/sound/engine.ts`, `lib/sound/manifest.ts`)

- 볼륨 설정을 추가한다. localStorage 키 `pockettwin-sound-volume`(manifest에 `SOUND_VOLUME_KEY`로 export), 값은 0~1 소수 문자열. 기본값 1.
- `manifest.ts`에 순수 함수 `parseVolumePref(value: string | null): number`(잘못된 값·null → 1, 0~1로 자름)와 `clampVolume(value: number): number`(NaN → 0, 0~1로 자름, 소수 둘째 자리 반올림)를 둔다.
- `engine.ts`에 `getVolume()`, `setVolume(value)`, `subscribeVolume(onChange)`를 export한다.
  - master 이득 = `muted ? 0 : volume`. 지금 `applyMutePreference`에서 `getMuted() ? 0 : 1`로 쓰는 곳과 `unlockAudio`의 초기값을 모두 이 식으로 바꾼다.
  - 드래그 중 매 이벤트마다 부르므로 `rampGain(..., MUTE_FADE_SEC)`로 짧게 바꾼다(끊김 없이).
  - `setVolume(v)`에서 v > 0이고 음소거 상태면 음소거를 푼다(볼륨을 올리면 소리가 나야 자연스럽다). v === 0이면 음소거 상태는 그대로 두되 아이콘은 음소거로 보인다.
  - 저장 실패(localStorage 예외)는 지금 음소거 처리처럼 메모리 값으로 대신하고 `warn`.
  - 다른 탭에서 바뀐 값(storage 이벤트)도 반영한다(지금 `handleStorage`처럼).
  - 기존 `getMuted`/`setMuted`/`subscribeMuted` 동작과 이름은 유지한다.
- 테스트: `lib/sound/manifest.test.ts`에 `parseVolumePref`, `clampVolume` 경계값 테스트를 더한다.

### 1-2. 화면 (`app/game/_components/sound.tsx`)

- `SoundToggle({ tone, className })` 이름과 props는 그대로 둔다(쓰는 곳: `screen.tsx`, `judging-phase.tsx`).
- 버튼을 누르면 버튼 바로 아래(가운데 정렬, `top: 100% + 0.5rem`)에 세로 볼륨 패널을 연다. 다시 누르거나, 패널 밖을 누르거나(pointerdown), Escape를 누르면 닫힌다. 닫힐 때 포커스는 버튼으로 돌아온다.
- 패널: 둥근 알약 모양(폭 약 2.75rem, 높이 약 10rem), 어두운 화면(`tone="dark"`)은 반투명 밤색 + blur, 밝은 화면은 크림색 카드. 위에 퍼센트 숫자(작게), 가운데 세로 트랙(채움은 아래에서 위로, 금색 계열), 둥근 손잡이, 아래에 작은 스피커 버튼(누르면 음소거 켜기/끄기).
- 드래그: 트랙에서 pointerdown → `setPointerCapture`, pointermove로 세로 위치 → 0~1, pointerup에서 끝. 트랙을 탭하면 그 위치로 바로 간다. 터치 스크롤이 끼어들지 않게 트랙에 `touch-action: none`.
- 키보드·낭독기: 트랙에 `role="slider"`, `aria-orientation="vertical"`, `aria-valuemin=0`, `aria-valuemax=100`, `aria-valuenow`, `aria-valuetext`("볼륨 70%" / 음소거면 "음소거"), `aria-label="볼륨"`, `tabIndex=0`. ↑/→ +5, ↓/← −5, PageUp/PageDown ±10, Home 0, End 100. 패널이 열리면 트랙에 포커스.
- 버튼 아이콘: `muted || volume === 0`이면 지금의 음소거 아이콘, 아니면 볼륨 크기에 따라 물결 1~2개. `aria-label`은 "볼륨 조절", `aria-expanded`, `aria-controls`.
- 첫 사용자 동작에서 `unlockAudio()`를 부르는 지금 동작은 유지한다.
- 패널은 다른 요소에 가려지지 않아야 한다. 헤더는 `sticky z-30`, 심사 대기 화면의 버튼은 `z-[60]` 고정 영역 안에 있다. 패널을 버튼의 기준 상자 안 `absolute`로 두고 충분한 z-index를 준다. 휴대폰 폭(440px 틀) 오른쪽 끝에서 잘리지 않게 한다.
- `useSyncExternalStore`로 볼륨·음소거를 구독한다(서버 렌더링 값: 볼륨 1, 음소거 false).

## 2. 무대 커튼을 실제 벨벳 천처럼 (`app/game/_components/stage-curtain.tsx`, `app/globals.css` 커튼 절)

지금 커튼(`.stage-curtain-folds`)은 반복 그라디언트 한 장이라 "네모난 돌판" 같다. **무거운 벨벳 천의 질감과, 내려오고 올라갈 때 펄럭이는 움직임**을 준다.

### 바꾸지 않는 것

- `StageCurtain`의 props(`mode`, `durationMs`, `delayMs`, `sound`, `onDone`, `children`)와 의미, `onDone`이 바깥 `.stage-curtain` 요소의 animationend(그리고 여유 타이머)에서 한 번만 불리는 동작. 안쪽 요소에 애니메이션을 더하면 그 animationend도 올라오므로 지금처럼 `event.target === event.currentTarget`로 거르는 것을 유지한다. `onAnimationStart` 효과음도 바깥 요소 기준 그대로.
- 바깥 이동 키프레임 `curtain-rise-valance`, `curtain-drop`의 시간·이동 거리와 `lib/game/transitions.ts`의 시간 값.
- **올라간 끝 상태에서 아랫단 모양이 쇼 화면 위쪽 장식 천(`.velvet-valance`, globals.css)과 정확히 같은 자리·모양이어야 한다**(커튼이 장식 천으로 "딸깍" 바뀌는 연출). 아랫단 높이 2.1rem, 물결 주기·색·금색 선 위치를 바꾸지 말고, 아랫단의 펄럭임은 끝날 때 반드시 0으로 돌아와 멈춘다.
- 닫혀 있을 때(`closed`, `drop` 끝) 화면 전체를 빈틈없이 가린다(아래 화면이 비치면 안 된다). 펄럭이는 동안에도 위쪽·양옆에 틈이 생기지 않게 천을 화면보다 조금 넓게 그린다.

### 질감

- 천을 세로 주름 띠 여러 개(예: 12~16개, 폭을 조금씩 다르게)로 나눠 그린다. 각 띠는 가운데가 밝고(빛을 받는 볼록한 면, 살짝 광택) 가장자리로 갈수록 깊게 어두워지는 원기둥 음영 그라디언트. 띠마다 밝기를 조금씩 다르게 해 반복 무늬처럼 보이지 않게 한다.
- 벨벳 특유의 결: 아주 옅은 세로 결/잡음(인라인 SVG `feTurbulence` 데이터 URI를 배경 한 겹으로, 불투명도 낮게).
- 위쪽은 천장 그늘로 어둡고, 아래쪽 끝은 무게감 있게 살짝 어둡다. 아랫단 물결 바로 위에 주름이 모이는 그림자.
- 색은 지금 팔레트(#5a0e20 ~ #b02a49, 금색 `var(--color-gold)`)를 유지한다.

### 움직임 (안쪽 요소에만, transform/opacity만 써서 GPU 합성)

- **내려올 때(drop):** 떨어지는 동안 아래쪽이 공기 저항으로 뒤로 밀린 듯 주름 띠들이 위쪽을 축(transform-origin: top)으로 조금씩 다른 위상·크기로 흔들리고(skewX/rotate 1~3°, scaleX 미세 변화), 아랫단이 물결친다. 바닥에 닿은 뒤에는 0.6~0.9초 동안 감쇠하며 흔들림이 잦아든다. 커튼 전체 이동이 끝나는 시점(animationend)은 바뀌지 않는다(안쪽 감쇠 흔들림은 그 뒤에 조금 더 이어져도 된다).
- **올라갈 때(rise-to-valance):** 들려 올라가는 동안 아래쪽이 늦게 따라오는 느낌으로 띠들이 흔들리고, 장식 천 자리에 걸릴 때 살짝 출렁이고 멈춘다. 끝에는 아랫단 변형이 완전히 0이어야 한다.
- **닫혀 있는 동안(closed, 무대 세팅 중):** 아주 느리고 작은 숨쉬기 출렁임(주기 4~7초, 띠마다 위상 다르게). 로딩 문구(children)는 흔들지 않는다.
- 띠마다 지연·크기를 CSS 변수로 다르게 준다(`style={{ "--i": n }}` 등). 값은 렌더마다 바뀌지 않게 고정된 배열이나 인덱스 계산으로 정한다(Math.random을 렌더 중에 쓰지 않는다 — hydration·StrictMode).
- **동작 줄이기(`prefers-reduced-motion`):** 안쪽 펄럭임·숨쉬기를 모두 끈다(정적 질감만). `usePrefersReducedMotion`과 CSS `@media (prefers-reduced-motion: reduce)` 둘 다 고려.
- 휴대폰에서 끊기지 않게: 요소 수를 적게(띠 16개 이하), filter 애니메이션 금지, `will-change: transform`은 움직이는 요소에만.

## 확인

- `npm test`, `npx eslint`, `npx tsc --noEmit` 통과.
- 바꾼 파일 목록과, 테스트로 확인한 것 / 브라우저로 확인하지 못한 것을 나눠 보고한다.
