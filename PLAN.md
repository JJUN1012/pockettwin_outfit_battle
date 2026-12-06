# PLAN: 양옆 커튼을 없애고 배경 전체를 이어지는 커튼으로

## 배경

심사 연출(`reveal`)의 쇼 화면은 `.show-track`(폭 200%, 왼쪽 런웨이, 오른쪽 심사석)이 가로로 이동한다. 직전 작업으로 두 장면에 양옆 커튼(`Drape`)과 위 장식 천(`Valance`)을 장면마다 그려, 경계에서 커튼이 이어지게 했다.

**사용자 요청(확정):** 양옆 커튼은 치운다. 대신 **장면 뒤 배경 전체가 커튼**이고, 이 배경 커튼이 런웨이에서 심사석까지 끊김 없이 이어진다.

정한 것:
- 양옆 `Drape`(커튼 자락·묶은 끈)는 두 장면 모두에서 없앤다. 위쪽 장식 천(`Valance`)은 그대로 두고 지금처럼 경계에서 이어진다.
- 런웨이의 벽(`#wall` 사각형)과 심사석의 뒷벽(`#juryWall` 사각형, 벽 판넬 `WALL_PANELS`, y 44·48의 금색 선)을 **같은 주름 커튼 배경**으로 바꾼다.
- 런웨이의 아치형 문(문 빛, 테두리 포함)은 모델이 나오는 입구이므로 그대로 두고 커튼 배경 위에 그린다.
- 심사석 조명(빛 기둥)은 그대로 둔다.

**먼저 읽을 것:** `app/game/_components/show-drapes.tsx`, `runway-scene.tsx`, `jury-scene.tsx`, `jury-scene.test.ts`, `participant-reveal.tsx`(심사석 장식 천 위상 `juryValancePhase`를 ResizeObserver로 계산), `lib/game/drapes.ts`·`drapes.test.ts`. Next.js 16 API는 `AGENTS.md` 안내대로 `node_modules/next/dist/docs/`를 확인한다.

**바꾸지 않는 것:** `/api/judge`, `lib/judge/*`, `GameState`·sessionStorage, 점수·카운터·공개 지연·자동 진행·되돌아오는 이동 동작과 시간 값, 첫 참가자 앞 `StageCurtain`, `Screen`의 위쪽 장식 천, 페이지 스크롤바 숨김(`app/globals.css`), 장식 천 그림, 런웨이 바닥·원형 단·모델·관객석·사진기자, 심사위원·책상·팻말 그림, CLAUDE.md, docs/*, `.codex/hooks.json`. 새 npm 패키지를 추가하지 않는다. lint를 끄는 주석을 쓰지 않는다.

## 구현

1. **공통 배경 커튼 컴포넌트.** `show-drapes.tsx`(또는 같은 폴더 새 파일)에 `CurtainBackdrop`을 만든다. 두 장면 SVG(viewBox 400×540, `xMidYMid slice`) 안에서 배경으로 그리는 `<g>`를 돌려준다.
   - props: `bottom`(커튼 아래 끝 y, viewBox 단위), `phase`(가로 위상, 기본 0).
   - 그림: y 0~`bottom`을 덮는 세로 주름 벨벳. 주름은 주기 `CURTAIN_PLEAT_PERIOD = 40`(viewBox 단위, 장식 천 물결 주기와 같게)으로 반복되는 세로 띠(밝은 마루·어두운 골, 기존 `velvet` 그라디언트 색 계열을 바탕으로 장면보다 어둡게, 예: #3a0a17 ~ #7d1a33)로 그린다. SVG `<pattern>`(`patternUnits="userSpaceOnUse"`, 폭 40)과 `patternTransform="translate(phase 0)"` 또는 반복 경로로 만든다.
   - 그 위에 세로 음영 그라디언트(위쪽 장식 천 아래 그림자, 아래 끝으로 갈수록 어두워짐)와 아래 끝 그림자 띠(지금 심사석 `WALL_BOTTOM - 6` 띠처럼)를 둔다. 이 음영은 `bottom` 기준 상대 위치로 그려, 두 장면에서 `bottom`이 같으면 경계에서 정확히 같은 밝기가 되게 한다.
   - 그라디언트·패턴 id는 `useId`로 장면마다 고유하게 한다.
   - 장면 밝기를 위해 커튼은 앞에 오는 문·모델·심사위원보다 확실히 어둡게 한다(지금 벽 정도의 어두운 밤 분위기 유지, 빨간 기운만 더한다).
2. **경계 연속성.**
   - **가로(주름):** 장식 천과 같은 원리로, 심사석 배경 커튼 주름을 `phase = (2c) mod 40`만큼 옮기면 런웨이 주름과 이어진다. `lib/game/drapes.ts`의 `valanceSeamPhase`를 주기 인자를 받는 일반 함수(예: `seamPhase(frameW, frameH, period)`)로 바꾸거나 그대로 쓰고(주기가 40으로 같으므로), 심사석 쪽 `CurtainBackdrop`과 `Valance`에 같은 phase를 넘긴다. 런웨이 쪽은 0. `participant-reveal.tsx`의 기존 ResizeObserver 값을 `JuryScene`에 prop(예: `curtainPhase`)으로 넘긴다.
   - **세로(커튼 아래 끝):** 런웨이 벽 아래 끝은 `RUNWAY_FAR.y = 216`, 심사석은 `WALL_BOTTOM = project([0, 0, -22])[1]`(약 279.5)라 경계에서 커튼 끝 높이가 어긋난다. **심사석 뒷벽을 더 멀리 두어 `WALL_BOTTOM`이 216과 같게** 한다(벽 깊이를 상수로 두고 `HORIZON + FOCAL * CAMERA_Y / depth = 216`이 되게 계산하거나, 상수 `CURTAIN_BOTTOM = 216`을 공통 모듈에 두고 심사석 벽 깊이를 거기서 역산). 바닥 줄(`FLOOR_LINE_SPREAD`)·바닥 그라디언트는 새 `WALL_BOTTOM`을 따라 자연스럽게 바뀐다. 카메라(`CAMERA_Y`, `FOCAL`, `HORIZON`)·책상·심사위원 좌표는 바꾸지 않는다. 두 장면이 같은 상수를 쓰게 해 다시 어긋나지 않게 한다.
   - 런웨이 바닥(`#floor`)과 심사석 바닥(`#juryFloor`)은 경계에서 색이 크게 다르지 않은지 확인하고, 차이가 눈에 띄면 심사석 바닥 그라디언트 위쪽 색을 런웨이 바닥 위쪽 색에 맞춘다(바닥 아래쪽은 그대로).
3. **양옆 커튼 제거.** `ShowDrapes`에서 `Drape` 두 개를 지운다(장식 천만 남는다. 컴포넌트 이름은 그대로 두거나 `ShowValance` 등으로 바꿔도 된다). `Drape` 함수가 더 이상 안 쓰이면 지운다.
4. **심사석 정리.**
   - 직전 작업에서 커튼을 피하려고 옮긴 책상 `DESK.x`(0.8 → 1)는 원래 값 **0.8로 되돌린다**(양옆 커튼이 없어졌으므로).
   - `jury-scene.test.ts`의 커튼 겹침 검사는 양옆 커튼 대신 **장식 천 아래**를 기준으로 바꾼다: 의자·인물·들어 올린 팻말(튀어 오름 110% 포함)이 장식 천 아래 끝(viewBox y 약 54)보다 아래에 있고, 화면 좌우 밖(x 0~400)으로 나가지 않는다. 더 쓸모없어진 export는 정리한다.
   - "The Jury" 라벨은 지금 위치(`top-[12%]`, 장식 천 아래)를 유지한다.
5. **테스트.** `lib/game/drapes.test.ts`: 주름 경계 연속성(임의의 c에서 런웨이 주름 경계를 경계 너머로 연장한 위치와 심사석 phase 적용 주름 경계가 일치), 심사석 벽 아래 끝이 런웨이 벽 아래 끝(216)과 같은지(`jury-scene.tsx`나 공통 모듈에서 값을 export해 검사).

## 확인

1. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`가 모두 통과한다.
2. 작업 결과를 짧게 요약해 출력한다(바꾼 파일, 직접 확인하지 못한 것).
