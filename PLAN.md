# PLAN: 깨진 병합으로 문법 오류가 난 `runway-scene.tsx` 바로잡기

## 배경

병합 커밋 `19d2b6c`("Merge branch 'main' into visual_music_improvement")에서 `app/game/_components/runway-scene.tsx` 충돌을 잘못 풀었다. 두 쪽 블록(문틀 path, 런웨이·원형 단, 모델 `<g>` 등)이 함께 남아 JSX가 깨졌고, `origin/main`(`0e32a59`)에서 `/`와 `/game`이 HTTP 500을 낸다.

```
runway-scene.tsx(212,9): error TS2657: JSX expressions must have one parent element.
runway-scene.tsx(226,9): error TS1005: ')' expected.
```

이 파일 외에는 충돌 흔적이 없다(`git grep` 충돌 표시 없음, `tsc --noEmit` 오류는 이 파일뿐).

## 두 부모가 바꾼 것 (병합 기준 `819f405`)

- **main 쪽 (`19d2b6c^2`)** — 구조 변경. 이 구조를 그대로 유지한다.
  - `import { useEffect, useState, type ReactNode } from "react";`
  - props에 `behindModel?: ReactNode`(주석 포함) 추가. `participant-reveal.tsx`가 `behindModel={<EmoteBalloons />}`로 쓴다.
  - 반환값이 `<>…</>` 안의 세 층이다:
    1. 뒤 배경 `<svg role="img" aria-label=…>`: defs, 커튼·바닥, 문, 문틀 path, 런웨이·원형 단, 전구, 조명 빔과 빛 웅덩이.
    2. `{behindModel}`
    3. 앞 `<svg … className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>`: 모델(`showModel &&`)과 관객석·카메라 두 대.
- **visual_music_improvement 쪽 (`19d2b6c^1`)** — 시각 수치만 변경. 위 구조 안 같은 자리에 모두 반영한다.
  - `Camera` 안 사각형·원 6개의 색·선(어둡게 낮춘 값).
  - defs: `beam` 그라디언트를 `beamOuter`와 `beamCore` 두 개로 바꾸고 `filter id="beamSoft"`(feGaussianBlur stdDeviation 7) 추가. `pool` 첫 stop opacity 0.34.
  - 원형 단 아래 테두리 path `strokeOpacity="0.22" strokeWidth="0.8"`, 원형 단 윗면 ellipse `strokeOpacity="0.32" strokeWidth="0.9"`.
  - 조명: 빔 path 하나를 `beamOuter`(바깥, 원래 좌표)와 `beamCore`(가운데, `M190 0 L210 0 L${cx + rx * 0.62} ${cy} L${cx - rx * 0.62} ${cy} Z`) 두 path로 바꾸고 둘 다 `filter="url(#beamSoft)"`와 `mixBlendMode: "screen"`. 빛 웅덩이 ellipse에도 `filter="url(#beamSoft)"`.

## 구현

1. `git show 19d2b6c^2:app/game/_components/runway-scene.tsx`(main 쪽)를 기준으로 삼고, `git diff 819f405 19d2b6c^1 -- app/game/_components/runway-scene.tsx`의 변경(위 목록)을 같은 요소에 그대로 적용해 파일을 다시 만든다. 빔·웅덩이·defs는 1층(뒤 배경) svg 안에 있다.
2. 결과 파일에는 각 블록이 정확히 한 번씩만 있어야 한다: 문틀 path 1개, `{/* 런웨이와 원형 단 */}` 1개, `runway-model` 모델 `<g>` 1개, `{behindModel}` 1개, `<AudienceRow />` 1개, `<Camera` 2개.
3. 이 파일 말고는 고치지 않는다. 동작·문구·타이밍은 바꾸지 않는다.

## 확인

- `npx tsc --noEmit -p .` 오류 없음.
- `npm test` 통과.
- `npm run lint`에서 이 파일에 새 오류가 없다.
