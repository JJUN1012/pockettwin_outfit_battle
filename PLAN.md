# PLAN: 런웨이 장면과 심사석 장면의 바닥을 끊김 없이 잇기

## 배경

심사 연출에서 쇼 화면(`show-track`)은 런웨이 패널과 심사석 패널을 나란히 두고 왼쪽으로 밀어 심사석을 비춘다. 화면이 이동하는 동안 두 패널이 맞닿는 자리(이음매)에서 바닥이 끊겨 보인다. 브라우저에서 이동 중간(`translateX(-25%)`)을 고정해 확인한 원인:

1. **심사석의 분홍 빛 웅덩이(`STAGE_POOL`)**: 반전 후 x≈−40에 반지름 150으로 그려져 심사석 왼쪽 끝에서 잘린다. 이음매에 밝기가 확 바뀌는 세로 경계가 생긴다.
2. **심사석의 방사형 바닥 줄(`FLOOR_LINES`)**: 심사석 가운데 소실점으로 모이는 줄이라 런웨이 쪽에서 이어질 수 없다. 이음매에서 줄이 갑자기 끊긴다.
3. **관객석(`Audience`)**: 런웨이 아래쪽에만 있어 이음매에서 관객 머리 줄이 뚝 끊기고, 심사석 아래는 비어 있다.
4. 바닥 그라디언트는 두 장면이 같은 색(`#0f0d1d → #07060f`)이지만 따로 정의되어 있다.

## 핵심 원리

두 패널은 같은 viewBox(400×540)와 `preserveAspectRatio="xMidYMid slice"`, 같은 패널 크기를 쓰므로 **세로 좌표는 두 장면에서 화면상 같은 높이**다. 가로는 `viewBoxCropX(w, h)` = c만큼 양쪽이 잘려, 이음매에서 런웨이의 viewBox x = 400 − c와 심사석의 x = c가 맞닿는다.

- **x에 따라 변하지 않는 요소**(세로 그라디언트, 수평선)는 자동으로 이어진다.
- **x 방향으로 주기 P가 있는 무늬**는 P가 400의 약수일 때 심사석 쪽 무늬를 `(2c) mod P`만큼 오른쪽으로 옮기면 이어진다. 커튼 주름·장식 천에 이미 쓰는 `valanceSeamPhase`가 바로 이 방식이다.
- 그 밖의 요소(빛 웅덩이처럼 x에 따라 변하는 것)는 이음매 근처(각 패널의 가로 양 끝)에 두지 않는다.

## 바꿀 파일

1. **`lib/game/drapes.ts`**
   - `export function seamPhase(frameW: number, frameH: number, period: number): number` 추가: `(2 * viewBoxCropX(frameW, frameH)) % period`. `period`가 양의 유한수가 아니거나 `DRAPES_VIEW_W % period !== 0`이면 `RangeError`.
   - `valanceSeamPhase(w, h)`는 `seamPhase(w, h, VALANCE_PERIOD)`를 돌려주게 바꾼다(동작 동일).
   - `export const AUDIENCE_PERIOD = 100;` 추가.
2. **`app/game/_components/stage-floor.tsx`** (새 파일, 두 장면이 함께 쓰는 바닥)
   - `StageFloor({ top }: { top: number })`: `<g aria-hidden>` 안에 (a) `useId`로 만든 id의 세로 그라디언트(`#0f0d1d` → `#07060f`, 지금과 같은 색)로 `x=-VIEW_W`, `width=3*VIEW_W`, `y=top`부터 `VIEW_H`까지 채운 사각형, (b) 수평 바닥 판자 줄. 줄의 y는 `export const FLOOR_LINE_YS = [60, 30, 18, 12, 8, 6].map((d) => 200 + 1750 / d)` (심사석 카메라와 같은 지평선 200, 카메라 높이 × 초점 = 2.5 × 700 = 1750. 깊이 d 미터의 바닥 위치. 주석으로 이 관계를 적는다). 각 줄은 `x1=-VIEW_W`, `x2=2*VIEW_W`, `stroke="#fff" strokeOpacity="0.05"`, `strokeWidth="1"`. 위치가 x와 무관하므로 이음매에서 그대로 이어진다.
   - `AudienceRow({ phase = 0 }: { phase?: number })`: 관객 머리 줄. 지금 `runway-scene.tsx`의 `Audience` 모양(어깨 타원 rx19 ry14 `#0a0815`, 머리 원 r11 `#0a0815`, 금색 테두리 opacity 0.16)을 그대로 쓰되 **주기 `AUDIENCE_PERIOD`(100)마다 같은 무늬**가 되게 한다: 한 주기 안 머리 3개, x 오프셋 `[0, 33, 67]`, y `[528, 532, 536]`(지금처럼 높이가 번갈아 다르다). x = `phase + k * 100 + offset`으로 k를 −2 ~ 5 정도 돌려 viewBox −100 ~ 500을 덮는다. key는 k와 오프셋 인덱스로 만든다.
3. **`app/game/_components/runway-scene.tsx`**
   - 지금의 `floor` 그라디언트 정의와 바닥 `rect`를 `<StageFloor top={RUNWAY_FAR.y} />`로 바꾼다(커튼 바로 다음, 문·런웨이보다 먼저 그려 런웨이 띠와 원형 단이 판자 줄을 덮게 한다).
   - `Audience`를 지우고 그 자리에 `<AudienceRow />`(phase 0)를 둔다. 그리는 순서(모델 뒤, 카메라 앞)는 그대로.
4. **`app/game/_components/jury-scene.tsx`**
   - props에 `audiencePhase: number` 추가.
   - `juryFloor` 그라디언트, 바닥 `rect`, `FLOOR_LINES`·`FLOOR_LINE_SPREAD`와 방사형 줄을 지우고 `CurtainBackdrop` 다음에 `<StageFloor top={WALL_BOTTOM} />`.
   - `STAGE_POOL`과 그 `ellipse`, 쓰지 않게 되는 `juryPool` 그라디언트를 지운다(이음매에서 잘리는 빛).
   - 책상까지 다 그린 뒤, **`MIRROR` 그룹 바깥**(반전되지 않게)에 `<AudienceRow phase={audiencePhase} />`를 그린다. 관객 머리는 y≈517 아래라 책상(아래 끝 y < 500 수준)을 가리지 않아야 한다. 테스트로 확인한다(아래).
5. **`app/game/_components/participant-reveal.tsx`**
   - 이미 있는 `ResizeObserver`에서 `juryCurtainPhase`와 함께 `audiencePhase = seamPhase(width, height, AUDIENCE_PERIOD)`도 상태로 저장하고 `JuryScene`에 넘긴다.
6. **테스트**
   - `lib/game/drapes.test.ts`: `seamPhase`가 (a) `valanceSeamPhase`와 같은 값을 주는지, (b) 잘못된 period(0, 음수, NaN, 400의 약수가 아닌 값 예: 33)에서 `RangeError`인지, (c) 관객 무늬가 이어지는지: crop c(0, 3.25, 20, 27.5, 65, 91.75, 139.125)마다 `width = 400 − 2c`로 phase를 구하고, 런웨이 무늬 위 점 x_r = 400 − c + t(t = 0, 12.5, 50, 99)와 심사석 무늬 위 점 x_j = c + t − phase에 대해 `(x_r mod 100)`과 `(x_j mod 100)`이 같은지(부동소수 근사).
   - `app/game/_components/jury-scene.test.ts`: 책상 앞면·끝면 polygon의 가장 아래 y가 관객 머리 원의 가장 위 y(528 − 11 − 1 = 516)보다 작은지 확인한다(필요하면 jury-scene에서 책상 아래 끝 y를 `export const DESK_BOTTOM_Y`로 내보낸다). 기존 테스트가 `FLOOR_LINES` 등 지운 상수를 쓰면 함께 정리한다.

## 하지 않을 것

- 커튼·장식 천, 심사위원·팻말·책상 모양, 런웨이 띠·원형 단·조명·카메라, 화면 이동 타이밍은 바꾸지 않는다.
- 이번 코디 점수 카드(`round-score-badge.tsx`)는 그대로 둔다.
- `CLAUDE.md` 화면 설명은 바꾸지 않는다. `docs/decisions.md` 심사 연출 항목 근처에 한 줄 추가: "**바닥 이음매 (2026-12-07):** 런웨이와 심사석은 한 무대를 옆으로 비추는 것이므로 바닥 그라디언트·수평 판자 줄·관객석을 두 장면이 공유하고, 관객석은 커튼과 같은 방식으로 이음매 위상을 맞춘다. 이음매에서 잘리던 심사석 빛 웅덩이와 방사형 바닥 줄은 뺐다."

## 확인

- `npm run lint`, `npx tsc --noEmit`, `npm test`가 통과해야 한다.
