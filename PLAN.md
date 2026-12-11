# PLAN: 심사 연출 배경 커튼과 심사위원 책상을 무광 스웨이드 느낌으로

## 배경

사용자 요청: "배경에 있는 커튼들도 스웨이드 재질처럼 보이게 하고, 심사위원 테이블에도 적용해 줘."

직전 작업에서 화면 전환 커튼(WebGL, `curtain-cloth.ts`)은 무광 스웨이드로 바꿨다(분홍 광택 제거, 명암 대비 완화, 잔 털결). 이번에는 심사 연출(`reveal`)의 SVG 그림을 같은 느낌으로 맞춘다.

- 배경 커튼: `app/game/_components/show-drapes.tsx`의 `CurtainBackdrop`. 런웨이(`runway-scene.tsx`, `phase` 없음 = 0)와 심사석(`jury-scene.tsx`, `phase={curtainPhase}`)이 같이 쓴다. 주름은 `CURTAIN_PLEAT_PERIOD`(40) 폭의 세로 그라디언트 패턴이고, 가운데 `#7d1a33`가 밝게 솟아 번들거린다.
- 심사위원 책상: `jury-scene.tsx`의 3번째 SVG 층. 앞면 `juryDeskFront`(#82203a → #4d0e1e), 윗면 `juryDeskTop`(#fbf4e8 → #d6c6ad, 거의 흰색이라 반질반질한 상판처럼 보임), 끝면 `#3e0b18`, 금색 테두리 `DESK_TRIM`.
- 두 장면의 커튼은 경계에서 한 장처럼 이어지도록 위상을 맞춘다(`participant-reveal.tsx`에서 `valanceSeamPhase`, `seamPhase`로 계산). **털결 무늬도 이 경계에서 끊기지 않아야 한다.**

## 구현

### 1. 공용 털결 무늬 — 새 파일 `app/game/_components/suede-nap.tsx`

- 스웨이드 잔 털결 노이즈 SVG를 data URI 상수로 둔다(필터를 매 프레임 계산하지 않도록 `<image>`로 한 번만 래스터화되게 한다. 화면 이동 중 성능 때문에 SVG `filter`를 장면 전체에 직접 걸지 않는다).
  ```ts
  const NAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' width='${SUEDE_NAP_TILE}' height='${SUEDE_NAP_TILE}'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85 0.55' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`;
  export const SUEDE_NAP_URI = `data:image/svg+xml,${encodeURIComponent(...)}`; // 올바르게 인코딩
  ```
  (인코딩은 `encodeURIComponent`로 전체를 감싸는 등 깨지지 않는 방식으로. `#`이 그대로 들어가지 않게 주의.)
- 컴포넌트 `SuedeNapPattern({ id, phase = 0 })`: `<pattern id={id} patternUnits="userSpaceOnUse" width={SUEDE_NAP_TILE} height={SUEDE_NAP_TILE} patternTransform={`translate(${phase} 0)`}>` 안에 `<image href={SUEDE_NAP_URI} width={SUEDE_NAP_TILE} height={SUEDE_NAP_TILE} />`. `<defs>` 안에 넣어 쓰는 조각이다.
- 털결은 칠할 면 위에 `fill={`url(#${id})`}`인 사각형/다각형을 한 겹 더 얹고 `style={{ mixBlendMode: "soft-light" }}`, `opacity`로 세기를 정한다.

### 2. `lib/game/drapes.ts`

- `export const SUEDE_NAP_TILE = 200;` 추가(`DRAPES_VIEW_W` 400을 나누므로 `seamPhase`에 그대로 쓸 수 있다).

### 3. 배경 커튼 — `app/game/_components/show-drapes.tsx`의 `CurtainBackdrop`

- props에 `napPhase?: number`(기본 0) 추가.
- 주름 그라디언트를 무광으로: 가운데 하이라이트를 낮추고 넓게 퍼뜨려 대비를 줄이고 채도를 살짝 낮춘다.
  ```
  0     #3d0d1a
  0.2   #4f1526
  0.45  #6a1c31
  0.65  #5a1729
  0.88  #441020
  1     #3d0d1a
  ```
- 주름 사각형 위, 그늘(`shadeId`) 사각형 **아래**에 털결 층을 넣는다: `SuedeNapPattern`(id는 `useId` 기반, `phase={napPhase}`)로 `width={DRAPES_VIEW_W} height={bottom}` 사각형, `opacity` 0.22, `mixBlendMode: "soft-light"`.
- `ShowValance`/`Valance`(위쪽 장식 천)는 바꾸지 않는다. 화면 전환 커튼 아랫단 CSS(`.velvet-valance`, `.stage-curtain-hem`)와 색을 맞춰 둔 것이라 따로 바꾸면 이음매가 어긋난다.

### 4. 경계 위상 — `app/game/_components/participant-reveal.tsx`, `jury-scene.tsx`

- `participant-reveal.tsx`에서 `juryCurtainPhase`, `audiencePhase`를 계산하는 곳(ResizeObserver 콜백)에 `setJuryNapPhase(seamPhase(width, height, SUEDE_NAP_TILE))`를 추가하고(상태 하나 추가, 초기값 0), `JuryScene`에 `napPhase={juryNapPhase}`로 넘긴다.
- `JuryScene` props에 `napPhase: number` 추가, `<CurtainBackdrop bottom={WALL_BOTTOM} phase={curtainPhase} napPhase={napPhase} />`.
- 런웨이(`runway-scene.tsx`)는 `napPhase` 기본값 0 그대로.
- 다른 `JuryScene` 사용처가 있으면(테스트 포함) 맞춰 고친다.

### 5. 심사위원 책상 — `jury-scene.tsx` 3번째 SVG 층

- `juryDeskFront` 대비를 줄이고 무광으로: `#6e1d31` → `#4a1220`.
- `juryDeskTop`을 반질반질한 흰 상판에서 따뜻한 크림색 스웨이드로: `#e8dccb` → `#cbb9a1`(밝기와 대비를 낮춤).
- 끝면 `#3e0b18`는 `#3b0e19` 정도로 거의 그대로.
- 털결을 책상 윗면·앞면·끝면에 얹는다: 이 SVG의 `<defs>`에 `SuedeNapPattern`(id 고유)을 넣고, `MIRROR` 그룹 안에서 각 면 폴리곤을 그린 직후 같은 `points`로 털결 폴리곤을 한 번씩 더 그린다(`fill=url(#nap)`, `mixBlendMode: "soft-light"`; 윗면 opacity 0.28, 앞면·끝면 0.22). 금색 테두리(`DESK_TRIM`)와 `DESK_BASE` 그림자에는 얹지 않는다.
- 금색 테두리, 바닥, 관객석, 조명은 바꾸지 않는다.

### 5-1. 심사위원 의자 — `jury-scene.tsx`의 `Chair`, `juryChairVelvet`

- 사용자 추가 요청으로 의자 등받이도 스웨이드로 맞춘다.
- `juryChairVelvet`(1번째 SVG 층 `<defs>`, 가운데 `#962140`가 밝게 솟음)을 무광으로: `#5a1426` → `#7a2036`(0.5) → `#5a1426`. id 이름은 그대로 둬도 된다.
- 의자는 자리마다 따로 그리는 작은 `<svg viewBox="0 0 66 172">` 안에 있어 1번째 층의 `<defs>`를 참조한다. 털결도 같은 방식으로 1번째 층 `<defs>`에 `SuedeNapPattern`을 하나 더 두고(고정 id, 예: `juryChairNap`, `phase` 0), `Chair` 안에서 등받이 경로(`M6 172 V96 Q6 64 33 64 Q60 64 60 96 V172 Z`)를 같은 `d`로 한 번 더 그려 털결을 얹는다(`fill="url(#juryChairNap)"`, `mixBlendMode: "soft-light"`, opacity 0.24, stroke 없음). 의자 칸은 작게 축소되어 그려지므로 털결이 너무 굵거나 흐려 보이면 이 패턴만 `patternTransform`에 `scale`을 더해(예: `scale(0.5)`) 의자 화면 크기에서 책상·커튼과 비슷한 굵기가 되게 한다.
- 금색 테두리 선과 금색 단추(원 5개), 안쪽 그늘 선은 그대로 둔다.
- 파일 위 주석의 "책상은 아무 표시(칸·명패) 없는 버건디 테이블이다"를 "책상은 아무 표시(칸·명패) 없는 버건디 스웨이드 테이블이다(윗면은 크림색 스웨이드)"로 고친다.

### 6. 테스트·확인

- `lib/game/drapes` 테스트가 있으면 `seamPhase(w, h, SUEDE_NAP_TILE)`가 유효한(예외 없는) 값을 주는지 한 줄 추가.
- `npm test`, `npm run lint`, `npx tsc --noEmit` 통과.
- data URI가 올바른 SVG인지(브라우저에서 깨진 이미지가 되지 않는지) 인코딩을 다시 읽어 확인한다.

### 7. 문서

- `docs/decisions.md`의 "커튼 천 (2026-12-10)" 항목에서 2026-12-11 스웨이드 문장 뒤에 이어서: "심사 연출의 배경 커튼과 심사위원 책상도 같은 무광 스웨이드 느낌으로 맞췄다(하이라이트를 낮추고 잔 털결 무늬를 soft-light로 얹음, 책상 윗면은 크림색 스웨이드). 심사위원 의자 등받이도 같은 스웨이드로 맞췄다. 털결 무늬도 런웨이·심사석 경계에서 위상을 맞춰 이어진다."

## 범위 밖

- 위쪽 장식 천(`ShowValance`), 화면 전환 커튼, 심사위원 그림, 바닥, 관객석은 바꾸지 않는다.
- 커밋하지 않는다.
