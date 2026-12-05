# PLAN: 화면 구현 (`/`, `/game`)

## 배경

서버(`/api/judge`)와 화면용 데이터·게임 로직(`data/*`, `lib/game/*`)은 끝났다. 이번에는 시작 화면과 게임 화면 전체를 만든다. **CLAUDE.md "전체 흐름", "화면 구현 가이드 (2026-12-05 확정)"와 docs/decisions.md "상태별 화면 동작과 문구", "화면 구현 기본값"을 먼저 읽고 그대로 따른다.** 이 PLAN은 그 명세를 파일 구조와 구현 방법으로 옮긴 것이다. 명세와 이 PLAN이 어긋나면 CLAUDE.md를 따른다.

REVIEW.md는 이전 작업의 리뷰라 이번 작업과 관계없다.

**바꾸지 않는 것:** `/api/judge`의 요청·응답 형식, `lib/judge/*`(서버 코드), `data/*`의 기존 export, `lib/game/types.ts`의 `GameState` 형식, CLAUDE.md, docs/decisions.md, `.codex/hooks.json`.

**이번 범위가 아닌 것:** 이모티콘 반응·채팅(CLAUDE.md에서 후속 범위), 실제 다른 사용자와의 매칭, 효과음.

## 공통 제약

1. **화면 import 범위.** 화면 코드는 `data/outfits.ts`, `data/themes.ts`, `data/opponents.ts`, `lib/judge/judges.ts`, `lib/judge/api-types.ts`(type import), `lib/game/*`만 import한다. `lib/judge`의 다른 파일(sharp, node:fs, SDK)은 import하지 않는다.
2. **Next.js 16.** `node_modules/next/dist/docs/`를 확인하고 쓴다. 이 프로젝트는 `cacheComponents: true`이므로 아래를 지킨다.
   - `Math.random()`, `Date.now()`, `new Date()`를 **렌더 중에 호출하지 않는다.** 이벤트 핸들러나 `useEffect` 안에서만 쓴다(`docs/messages/blocking-prerender-random-client.md`). 시간 측정은 `performance.now()`나 rAF 타임스탬프를 쓴다.
   - `sessionStorage`는 서버 렌더링 중에 없다. 아래 "클라이언트 전용 진입" 방식으로만 읽는다.
   - 화면 이동은 `next/navigation`의 `useRouter`를 쓴다.
3. **eslint.** `eslint-config-next`에 `react-hooks/set-state-in-effect`가 들어 있다. effect 안에서 동기적으로 `setState`를 부르지 않는 구조로 짠다. 타이머 콜백이나 rAF 콜백 안의 `setState`는 괜찮다. lint를 끄는 주석은 쓰지 않는다.
4. **화면 로직과 순수 로직 분리.** 단계 전환, 응답 판정, 연출 계산은 `lib/game/`의 순수 함수로 만들고 Vitest로 테스트한다. 컴포넌트는 이 함수들을 부르고 화면만 그린다. 새 패키지(jsdom, testing-library, 애니메이션 라이브러리 등)는 추가하지 않는다.
5. **무작위 인자.** 무작위가 필요한 순수 함수는 모두 `random = Math.random` 인자를 받는다.
6. **문구는 한국어.** 화면 문구는 docs/decisions.md의 제안 문구를 쓴다.

## 1. 순수 로직 (`lib/game/`)

### 1-1. `lib/game/flow.ts` (새 파일): 단계 전환

모든 함수는 `GameState`를 받아 **새 객체**를 돌려준다(입력을 바꾸지 않는다). 전제 조건이 맞지 않으면 `Error`를 던진다. 돌려주는 상태는 항상 `isConsistentGameState`를 통과해야 한다.

| 함수 | 전제 phase | 결과 |
|---|---|---|
| `finishMatching(state)` | `matching` | `phase: "theme"` |
| `startPicking(state)` | `theme` | `rounds`에 `{ picks: {} }` 추가, `phase: "pick"` |
| `setPick(state, participantId, outfitId)` | `pick` | 현재 라운드 `picks[participantId] = outfitId`. 같은 라운드의 **다른 자리**에서 이미 쓴 코디이거나 등록되지 않은 코디면 `Error` |
| `fillEmptyPicks(state, random?)` | `pick` | 빈자리를 그 라운드에서 아직 안 쓴 코디로 무작위로 채운다. 채운 자리는 그대로 |
| `startJudging(state)` | `pick` | 8자리가 다 찼는지 `roundOutfitIds`로 확인, `phase: "judging"` |
| `applyResult(state, result)` | `judging` | 현재 라운드 `result = result`, `phase: "reveal"` |
| `finishReveal(state)` | `reveal` | 라운드 수 < `ROUND_COUNT`이면 `standings`, 아니면 `podium` |
| `nextRound(state)` | `standings` | `phase: "theme"` |

보조 함수:

- `currentRound(state): RoundRecord | undefined`: `rounds`의 마지막 항목.
- `currentTheme(state): Theme`: 진행 중인 라운드의 주제. `theme` 단계에서는 `themeIds[rounds.length]`, 그 밖의 단계에서는 `themeIds[rounds.length - 1]`.
- `roundNumber(state): number`: 1부터 센 화면 표시용 라운드 번호(같은 기준).
- `nextEmptySeat(picks, after?: ParticipantId): ParticipantId | undefined`: `after` 다음 자리부터 p8까지, 그다음 p1부터 다시 훑어 첫 빈자리를 찾는다. `after`가 없으면 p1부터. 빈자리가 없으면 `undefined`.
- `usedOutfitIds(picks): Set<string>`.

### 1-2. `lib/game/judge-response.ts` (새 파일): 심사 응답 판정

```ts
type JudgeOutcome =
  | { kind: "success"; result: BattleSuccessResponse }
  | { kind: "rate_limited" }
  | { kind: "cancelled" };

function classifyJudgeResponse(status: number, body: unknown, expected: { themeId: string; outfitIds: string[] }): JudgeOutcome
```

- `status === 200`이고 `body`가 성공 응답 형식이며 `body.theme.id === expected.themeId`, `rankings`의 outfitId 집합이 `expected.outfitIds`와 같으면 `success`.
- 형식 검사는 `lib/game/storage.ts`의 `isResult`(지금은 파일 내부 함수)를 export해서 재사용한다. 검사 기준을 두 벌로 만들지 않는다.
- `status === 429`이고 `body.error.code === "rate_limited"`이면 `rate_limited`.
- 그 밖의 모든 경우는 `cancelled`. 200이지만 형식이 틀리거나 주제·코디가 다른 경우도 포함한다.
- `fetch` 호출과 JSON 파싱은 컴포넌트에서 한다. 네트워크 오류나 JSON 파싱 실패면 이 함수를 부르지 않고 바로 `cancelled`로 처리한다.

### 1-3. `lib/game/reveal.ts` (새 파일): 심사 연출 계산

- `REVEAL_MIN_DELAY_MS = 500`, `REVEAL_MAX_DELAY_MS = 3000`, `COUNT_UP_DURATION_MS = 600`, `AUTO_ADVANCE_MS = 1500`.
- `drawRevealDelays(random?): Record<JudgeId, number>`: 심사위원마다 독립적으로 `500 + Math.floor(random() * 2501)`ms(500~3000 정수 균등 분포).
- `easeOutCubic(t)`: `1 - (1 - t) ** 3`, `t`는 0~1로 자른다.
- `countUpValue(from, to, elapsedMs, durationMs = COUNT_UP_DURATION_MS): number`: `from + Math.round((to - from) * easeOutCubic(elapsedMs / durationMs))`. `elapsedMs >= durationMs`이면 정확히 `to`. `to >= from`일 때 `elapsedMs`가 늘면 결과가 줄지 않는다.
- `participantRoundScore(round, participantId): Ranking`: 그 라운드 `result.rankings`에서 그 참가자가 고른 outfitId의 항목. 없으면 `Error`.
- `startTotal(state, participantId): number`: `computeStandings(state, state.rounds.length - 1)`에서 그 참가자의 `total`(이전 라운드까지 누적, 라운드 1은 0).

### 1-4. 테스트

`lib/game/flow.test.ts`, `lib/game/judge-response.test.ts`, `lib/game/reveal.test.ts`를 추가한다.

- **flow:** 한 게임 전체 경로(matching → theme → pick → judging → reveal → standings → … → podium)를 함수로 이어 돌리며 매 단계 `isConsistentGameState`가 true인지 확인한다. result는 `battle-contract.json`의 `uiResponse`를 picks에 맞춰 바꿔 쓴다. 이 밖에 다음을 확인한다.
  - 잘못된 phase에서 호출하면 `Error`.
  - `setPick`: 다른 자리의 코디와 중복이면 `Error`, 같은 자리에 다시 넣는 것은 허용, 자리 교체 가능.
  - `fillEmptyPicks`: 고정 난수에서 채운 자리는 그대로이고 결과에 중복이 없다.
  - `nextEmptySeat`: 순환 탐색, 빈자리가 없으면 `undefined`.
  - 라운드 3 뒤 `finishReveal`은 `podium`.
  - 입력 상태가 바뀌지 않는다.
- **judge-response:** 200 정상, 200인데 형식 오류·주제 불일치·코디 불일치, 429 rate_limited, 429인데 다른 code, 503 game_cancelled, 400, 500.
- **reveal:** 지연이 500~3000 정수 범위(난수 0, 0.999999 경계 포함), `countUpValue`의 시작값·끝값·단조 증가·duration 초과, `startTotal`이 라운드 1은 0이고 라운드 2는 라운드 1 total.

## 2. 시작 화면 (`/`)

- `app/page.tsx`: 기본 템플릿을 지우고 게임 소개를 넣는다. 게임 이름, 한두 줄 설명(주제 3개, 8명, AI 심사위원 5명), "게임 시작" 버튼.
- `app/start-button.tsx` (`"use client"`): 누르면 `createGame()` → `saveGame()` → `router.push("/game")`. 이전 게임이 저장돼 있어도 새 게임으로 덮어쓴다. `canStartGame()`이 false면 버튼을 비활성화하고 "코디가 8개 이상 필요해요" 안내를 붙인다.
- `app/layout.tsx`: `lang="ko"`, metadata title "포켓트윈 AI 코디 배틀", description은 게임을 한 줄로 설명한다. 한글 폰트는 시스템 기본(sans-serif)이어도 된다.
- `app/globals.css`: 기본 템플릿의 다크 모드 배경 전환은 지워도 된다. 게임 화면은 밝은 테마 하나로 통일해도 된다.

## 3. 게임 화면 (`/game`) 구조

```
app/game/
  page.tsx                서버 컴포넌트. <GameApp />만 렌더
  _components/
    game-app.tsx          "use client". 클라이언트 전용 진입, 상태 보관, 단계별 화면 분기, 취소 처리
    matching-phase.tsx
    theme-phase.tsx
    pick-phase.tsx
    judging-phase.tsx
    reveal-phase.tsx      참가자 p1→p8 진행, <ParticipantReveal key={participantId}>
    participant-reveal.tsx 참가자 1명 연출(타이머, 카운터)
    judge-table.tsx       심사석(심사위원 5명, 팻말)
    judge-avatar.tsx      심사위원 캐릭터(직접 만든 SVG/CSS)
    standings-phase.tsx
    podium-phase.tsx
    standings-list.tsx    현재 순위·최종 순위 공용 목록
    cancel-notice.tsx     게임 취소 안내
    participant-avatar.tsx
    outfit-image.tsx
    use-count-up.ts       카운터 훅
```

이름과 쪼개는 방식은 바꿔도 된다. 다만 역할은 위와 같이 나눈다.

### 3-1. `game-app.tsx`: 진입과 상태

**클라이언트 전용 진입.** effect 안에서 setState를 부르지 않도록 다음처럼 만든다.

```tsx
const isClient = useSyncExternalStore(() => () => {}, () => true, () => false);
if (!isClient) return <로딩 표시 />;
return <GameRoot />;
```

- `GameRoot`는 `useState(() => loadInitial())`로 처음 상태를 정한다. `loadInitial`은 `loadGame()`을 부르고, 결과에 따라 `{ kind: "redirect" }`, `{ kind: "cancelled" }`(저장된 phase가 `judging`), `{ kind: "playing", state }` 중 하나를 돌려준다.
- `redirect`: effect에서 `clearGame()` 후 `router.replace("/")`. 화면에는 빈 로딩 표시만 둔다.
- 저장된 phase가 `judging`이면 다시 심사하지 않는다. `clearGame()` 후 취소 안내(`<CancelNotice kind="cancelled" />`)를 보여 준다.
- `reveal`이면 p1부터 연출을 다시 한다(연출 진행 위치는 저장하지 않는다). 그 밖의 단계는 저장된 단계 화면을 그대로 보여 준다. `matching`은 연출을 처음부터 한다.

**상태 변경.** 한 함수로 모은다.

```ts
function update(next: GameState) { saveGame(next); setState(next); }
```

단계 화면에는 `state`와 콜백(`onFinishMatching`, `onSetPick` 등)만 넘긴다. 콜백은 1-1의 순수 함수를 부른 뒤 `update`를 부른다.

**취소.** `cancel(kind: "rate_limited" | "cancelled")`는 `clearGame()` 후 취소 안내 화면으로 바꾼다. 이후에는 게임 상태를 저장하지 않는다.

### 3-2. 매칭 (`matching`)

- 위에 "상대를 찾는 중…"과 자리 8개를 둔다. p1("나")은 처음부터 보이고 p2~p8은 빈자리(물음표 실루엣 등)다.
- effect 안에서 전체 시간 `2000 + random * 2000`ms를 정하고, 그 안에서 p2~p8을 순서대로 하나씩 채운다. 간격은 고르게 나누거나 조금씩 흔들어도 된다. 채워질 때 아바타와 이름이 짧게 튀어나오는 애니메이션을 준다.
- 7명이 다 채워지고 잠깐(약 0.5초) 뒤에 `finishMatching`. 타이머는 effect cleanup에서 모두 정리한다. StrictMode에서 effect가 두 번 실행돼도 한 번만 전환되게 한다(cleanup이 타이머를 지우므로 그대로 두면 된다).
- 상대 프로필은 이미 `state.participants`에 들어 있다(`createGame`이 뽑았다). 여기서 다시 뽑지 않는다.

### 3-3. 주제 공개 (`theme`)

- "라운드 N / 3"과 `currentTheme(state).title`을 크게 보여 준다. 등장 애니메이션은 자유다.
- "코디 고르기" 버튼을 누르면 `startPicking`.

### 3-4. 코디 고르기 (`pick`)

- 위에서부터 주제(작게), 참가자 자리 8개, 코디 풀 그리드 순서로 놓는다. 화면 전체가 세로로 스크롤되어도 된다. 자리 줄은 `sticky`로 위에 고정하면 좋다.
- **선택된 자리**는 컴포넌트 로컬 상태다(저장하지 않는다). 처음에는 `nextEmptySeat(picks)`의 자리이고, 빈자리가 없으면 p1이다. 새로고침으로 다시 들어와도 같은 규칙을 쓴다.
- 자리 카드에는 아바타, 이름("나"는 강조), 고른 코디 썸네일이나 빈칸 표시가 있다. 선택된 자리는 테두리로 강조한다. 자리를 누르면 그 자리가 선택된다(채운 자리도 다시 고를 수 있다).
- 풀 그리드는 `OUTFITS` 순서 그대로다. 각 칸에는 코디 사진과 `outfitLabel(outfit)`을 보여 준다.
  - 선택된 자리 **외의** 자리에서 이미 쓴 코디는 비활성(흐리게 + 누가 썼는지 작은 아바타)으로 표시하고 누를 수 없다.
  - 선택된 자리에 지금 들어 있는 코디는 "선택됨"으로 표시한다.
  - 코디를 누르면 `setPick(선택된 자리, outfitId)` → 저장. 그다음 선택을 `nextEmptySeat(picks, 방금 채운 자리)`로 옮긴다. 빈자리가 없으면 선택은 그대로 둔다.
- "빈자리 무작위 채우기" 버튼: `fillEmptyPicks`. 빈자리가 없으면 비활성.
- "심사 시작" 버튼: 8자리가 다 차야 켜진다. 동작은 3-5.

### 3-5. 심사 요청과 로딩 (`judging`)

**요청은 "심사 시작" 버튼의 onClick에서만 보낸다.** `useEffect`로 요청하지 않는다.

1. 클릭하면 바로 버튼을 비활성화하고(ref로 중복 클릭을 막는다) `update(startJudging(state))`.
2. `outfitIds = roundOutfitIds(picks)`, `themeId = currentTheme(state).id`로 `fetch("/api/judge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ themeId, outfitIds }) })`. 화면에서 따로 시간 제한을 두지 않는다.
3. 응답 본문을 `response.json()`으로 읽는다. 네트워크 오류나 JSON 파싱 실패면 `cancel("cancelled")`.
4. `classifyJudgeResponse(status, body, { themeId, outfitIds })` 결과가 `success`면 `update(applyResult(...))`, `rate_limited`면 `cancel("rate_limited")`, `cancelled`면 `cancel("cancelled")`.
5. 응답이 오기 전에 컴포넌트가 사라졌으면(페이지 이탈) 결과를 무시한다. 언마운트 시 `AbortController`로 요청을 끊어도 된다.

이 비동기 처리는 단계 화면이 바뀌어도 끊기지 않도록 `game-app.tsx`(또는 거기서 만든 콜백)에 둔다.

**로딩 화면:** "심사위원 5명이 코디 8벌을 살펴보는 중…" 문구와 대기 애니메이션. 심사위원 캐릭터 5명이 고개를 갸웃거리는 정도면 충분하다. 보통 수 초~십여 초 걸린다.

### 3-6. 취소 안내 (`cancel-notice.tsx`)

- `cancelled`: "심사위원들이 결론을 내리지 못했어요. 이번 게임은 취소되었습니다."
- `rate_limited`: "잠시 후 다시 시도해 주세요."
- "처음으로" 버튼을 누르면 `router.push("/")`. 누르지 않아도 3초 뒤 자동으로 이동한다(타이머는 cleanup에서 정리). 다시 시도 버튼은 두지 않는다.

### 3-7. 8명 심사 연출 (`reveal`)

**`reveal-phase.tsx`:** 현재 참가자 인덱스(0~7)를 로컬 상태로 둔다. `<ParticipantReveal key={participant.participantId} ... onDone={next} />`를 렌더한다. key가 바뀌면 컴포넌트가 새로 마운트되어 타이머와 상태가 초기화된다. p8의 `onDone`에서 `update(finishReveal(state))`. 위쪽에 "라운드 N · k / 8" 진행 표시를 둔다.

**`participant-reveal.tsx`:** 참가자 1명의 연출.

- 받는 값: participant, 그 참가자의 이번 라운드 `Ranking`(`participantRoundScore`), `startTotal`, `onDone`.
- 위쪽에는 참가자 아바타·이름, 고른 코디 사진(크게), 누적 총점 카운터를 둔다. **`rank`는 보여 주지 않는다.** `themeAdjustment`, `themeReference`, `fallback`도 표시하지 않는다.
- 마운트 effect:
  1. `drawRevealDelays()`로 지연을 정하고 심사위원마다 `setTimeout`을 건다.
  2. 타이머가 끝나면 그 심사위원을 `revealed`에 추가하고, 카운터 목표값에 그 review의 `score`를 더한다. 상태 변경은 타이머 콜백 안에서 한다.
  3. cleanup에서 모든 타이머를 지운다.
- 카운터는 `use-count-up.ts`의 `useCountUp(target)`으로 그린다. 처음 표시값과 목표값은 모두 `startTotal`이다.
- 5명이 모두 공개되고 카운터 표시값이 목표값(`startTotal + ranking.total`)에 도달하면 "다음" 버튼이 켜진다. 동시에 `AUTO_ADVANCE_MS`(1.5초) 자동 진행 타이머를 건다. 버튼을 누르거나 타이머가 끝나면 `onDone`을 **한 번만** 부른다(ref로 막는다). 이 타이머도 cleanup에서 지운다.
- 개발 모드에서 확인할 수 있도록, 카운터가 멈춘 뒤 표시값이 `startTotal + ranking.total`과 다르면 `console.error`를 남긴다(`process.env.NODE_ENV !== "production"`일 때만).

**`use-count-up.ts`:**

- `useCountUp(target: number): number`. 내부에 `from`, `to`, `startTime`(rAF 타임스탬프)을 ref로 두고 rAF 루프에서 `countUpValue(from, to, now - startTime)`를 표시값으로 쓴다.
- `target`이 바뀌면 **현재 표시값**을 `from`으로, 새 `target`을 `to`로 잡고 시간을 0부터 다시 잰다. 그래서 숫자가 되돌아가거나 건너뛰지 않는다.
- `prefers-reduced-motion: reduce`이면 애니메이션 없이 바로 `target`을 표시한다. `useSyncExternalStore`로 `matchMedia`를 구독한다.
- 언마운트 시 `cancelAnimationFrame`.
- 첫 렌더에서는 `target`을 그대로 표시한다.

**`judge-table.tsx` / `judge-avatar.tsx`: 심사석 디자인**

- 화면 아래쪽에 가로로 긴 심사 테이블을 둔다. 테이블 앞면은 칸이 5개로 나뉜 패널이고, 각 칸에 `JUDGE_LABELS[judgeId]` 이름표를 붙인다. 뒤 배경은 화려한 무늬 벽이다(CSS gradient, `repeating-conic-gradient` 등으로 직접 만든다).
- 심사위원 5명을 `JUDGE_IDS` 순서로 테이블 뒤에 나란히 앉힌다. 캐릭터는 **직접 만든 단순한 SVG 또는 CSS 도형**(동그란 머리 + 몸통 + 유형별 소품·색)으로 그린다. 유형별 예시: 정석형은 안경과 클립보드, 예술가형은 베레모와 팔레트, 디자이너형은 줄자, 스토리텔러형은 책, 개성형은 번개 모양 머리띠. 외부 이미지나 기존 게임 캐릭터는 쓰지 않는다. 그리거나 흉내 내지도 않는다.
- 팻말: 손잡이가 달린 사각 팻말을 둔다.
  - 공개 전에는 팻말이 내려가 있거나 뒷면("?")이 보인다.
  - 공개되면 `transform: translateY` 트랜지션으로 머리 위까지 올라가며 앞면이 보인다. 앞면에는 `score`(크게)와 그 아래 `commonScore + individualScore`(예: "34 + 41", 작게)를 쓴다.
  - 공개 시점이 서로 달라서 팻말 높이가 제각각인 순간이 생겨야 한다.
- 화면 폭이 좁으면(모바일) 테이블과 팻말을 줄인다. 5명이 한 줄에 들어가야 한다.

### 3-8. 현재 순위 (`standings`)와 최종 순위

- `standings-list.tsx`: `computeStandings(state)` 결과를 **그 순서 그대로** 보여 준다. 화면에서 다시 정렬하지 않는다.
- 항목마다 순위를 표시한다. 같은 `rank`인 참가자가 둘 이상이면 "공동 N위", 아니면 "N위"다.
- 그 밖에 아바타·이름("나" 강조), 이번 라운드 점수(`roundTotals`의 마지막 값), 누적 총점 / `rounds.length × 500`을 보여 준다.
- `standings-phase.tsx`: 제목 "라운드 N 결과", 목록, "다음 주제" 버튼(`nextRound`).

### 3-9. 시상대 (`podium`)

- `podiumGroups(computeStandings(state))`. 단상은 가운데 1위(가장 높음), 왼쪽 2위, 오른쪽 3위다. 한 단에 여러 명이면 나란히 세운다. 빈 단은 빈 받침대만 보여 준다.
- 그 아래에 8명 최종 순위(`standings-list`, 1500점 만점)를 둔다.
- "처음으로" 버튼을 누르면 `clearGame()` 후 `router.push("/")`.

### 3-10. 공용 컴포넌트

- `participant-avatar.tsx`: `avatar.color` 배경의 원 안에 `avatar.emoji`. 크기는 prop으로 받는다.
- `outfit-image.tsx`: `next/image`로 `/${outfit.imageRef}`를 보여 준다. 코디 이미지는 비율이 제각각이다(761×496, 1024×1024 등). 고정 비율 상자 안에 `fill` + `object-contain` + 알맞은 `sizes`로 넣는다. `alt`는 `outfitLabel(outfit)`.

## 4. 문서 (`README.md`)

- 진행 상황 표의 화면 행을 "구현 완료(mock으로 전체 흐름 확인)"로 바꾸고 테스트 개수를 갱신한다.
- 구조 표에 `app/page.tsx`, `app/game/`, `lib/game/flow.ts`, `lib/game/judge-response.ts`, `lib/game/reveal.ts`를 추가한다.
- 다음 할 일에서 화면 구현 항목을 지우고, "브라우저에서 mock 전체 흐름 확인(아키텍트)"을 넣는다.

## 완료 조건

- `npm test`, `npx tsc --noEmit`, `npm run lint`가 통과한다.
- `npm run build`를 실행해 결과를 그대로 보고한다. 샌드박스 때문에 실패하면 우회 설정을 넣지 말고 오류 메시지를 보고한다(아키텍트가 샌드박스 밖에서 확인한다).
- 실제 모델 API는 호출하지 않는다. 브라우저 확인은 아키텍트가 `JUDGE_PROVIDER=mock`으로 한다.
- 커밋하지 않는다.
