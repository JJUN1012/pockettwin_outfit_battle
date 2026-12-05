# PLAN: 3라운드 게임용 데이터·게임 로직 모듈

## 배경

범위가 3라운드 게임(매칭 → 라운드 3번 → 시상대)으로 넓어졌다. **CLAUDE.md "전체 흐름", "화면 구현 가이드"와 docs/decisions.md "3라운드 게임으로 범위 확대"를 먼저 읽고 그대로 따른다.** 이번에는 화면이 가져다 쓸 데이터와 순수 로직 모듈만 만든다. 화면(`app/page.tsx`, `app/game/`)은 이번 범위가 아니다. `/api/judge`의 요청·응답 형식은 바꾸지 않는다.

**공통 제약:** 이번에 만드는 `data/*`, `lib/game/*`는 화면(클라이언트 컴포넌트)에서 import한다. `node:` 모듈, sharp, SDK, `lib/judge`의 서버 파일을 import하지 않는다(`lib/judge/judges.ts`, `lib/judge/api-types.ts`의 type import는 된다). 무작위가 필요한 함수는 모두 `random = Math.random` 인자를 받아 테스트에서 고정할 수 있게 한다.

## 1. 주제 (`data/themes.ts`)

- 아래 12개를 기존 `cheer-second` 다음에 추가한다. id와 제목은 그대로 쓴다. `late-mage`(sample)는 그대로 둔다.

| id | title |
|---|---|
| `dino-last-supper` | 공룡에게 잡아먹히기 전 마지막 만찬 |
| `alien-interview-late` | 외계인 회사 면접에 지각한 날 |
| `penguin-wedding-guest` | 펭귄 결혼식 하객인데 축의금을 잃어버림 |
| `zombie-day3-picnic` | 좀비 사태 3일째, 그래도 소풍은 간다 |
| `joseon-grandma-outing` | 조선시대로 시간여행 간 할머니의 첫 외출 |
| `cat-president-guard` | 고양이 대통령 취임식 경호원 |
| `haunted-hotel-checkout` | 귀신 나오는 호텔 체크아웃 10분 전 |
| `space-store-night-shift` | 우주정거장 편의점 야간 알바 |
| `kidnapped-by-pirates-exam` | 시험 기간에 해적선에 납치됨 |
| `melting-snowman-date` | 한여름에 녹아 가는 눈사람의 마지막 데이트 |
| `robot-first-love` | 로봇이 처음 사랑에 빠진 날 |
| `mushroom-ceo-vacation` | 버섯 숲 대기업 회장님의 휴가 |

- `drawThemes(count, random = Math.random): Theme[]`를 추가한다. `sample`이 아닌 주제 중 서로 다른 `count`개를 무작위 순서로 고른다(Fisher–Yates). `count`가 고를 수 있는 수보다 많거나 양의 정수가 아니면 `RangeError`.
- 기존 `drawTheme`을 쓰는 곳이 있으면 `drawThemes(1)[0]`로 바꾸고 `drawTheme`은 지운다.

## 2. 코디 풀 (`data/outfits.ts`)

- `Outfit`에 선택 필드 `title?: string`(화면 표시 이름)을 추가한다.
- `outfitLabel(outfit: Outfit): string`을 export한다. `title`이 있으면 그것, 없으면 `OUTFITS`에서의 위치로 "코디 N"(1부터).
- 풀 크기는 그대로(8개) 둔다. 임시 코디를 더 추가하는 것은 팀이 한다.

## 3. 가상 상대 (`data/opponents.ts`, 새 파일)

- `Opponent = { name: string; avatar: { emoji: string; color: string } }`, `OPPONENTS` 12명. 이름은 코디 게임 닉네임 느낌: 코디요정, 패션왕초보, 소품수집가, 반짝이중독, 레트로덕후, 모자장수, 핑크러버, 무채색장인, 리본공주, 츄리닝신사, 별빛디자이너, 고양이집사. emoji와 color(`#rrggbb`)는 서로 다르게 정한다. 실존 인물·브랜드 이름은 쓰지 않는다.
- `drawOpponents(count, random = Math.random): Opponent[]` — 서로 다른 `count`명. 범위 밖이면 `RangeError`.
- 플레이어 아바타 상수 `PLAYER_AVATAR`도 여기 둔다(상대와 겹치지 않는 emoji·color). 플레이어 이름은 "나".

## 4. 게임 로직 (`lib/game/`, 새 폴더)

### `lib/game/types.ts`

CLAUDE.md "게임 상태와 sessionStorage" 그대로:

- `ParticipantId = "p1" | ... | "p8"`, `PARTICIPANT_IDS`(순서 고정), `PARTICIPANT_COUNT = 8`, `ROUND_COUNT = 3`.
- `Participant = { participantId; name; avatar: { emoji; color }; isPlayer: boolean }`
- `RoundRecord = { picks: Partial<Record<ParticipantId, string>>; result?: BattleSuccessResponse }`
- `GamePhase = "matching" | "theme" | "pick" | "judging" | "reveal" | "standings" | "podium"`
- `GameState = { version: 1; participants: Participant[]; themeIds: string[]; rounds: RoundRecord[]; phase: GamePhase }`

### `lib/game/create.ts`

- `createGame(random = Math.random): GameState` — p1은 플레이어("나", `PLAYER_AVATAR`, `isPlayer: true`), p2~p8은 `drawOpponents(7)`. `themeIds`는 `drawThemes(ROUND_COUNT)`의 id. `rounds: []`, `phase: "matching"`.
- `canStartGame(): boolean` — `OUTFITS.length >= PARTICIPANT_COUNT`.
- `roundOutfitIds(picks): string[]` — p1→p8 순서. 8자리가 다 차 있지 않거나 중복이 있으면 `Error`.

### `lib/game/standings.ts`

- `Standing = { participant: Participant; roundTotals: number[]; total: number; rank: number }`
- `computeStandings(state: Pick<GameState, "participants" | "rounds">, uptoRound?: number): Standing[]`
  - `uptoRound`(라운드 개수, 기본: 전체) 앞쪽 라운드 중 `result`가 있는 라운드만 더한다. 연출의 시작 총점은 `computeStandings(state, 현재 라운드 인덱스)`로 얻는다.
  - 참가자의 라운드 점수 = 그 라운드 `picks[participantId]`의 outfitId를 `result.rankings`에서 찾은 `total`. 찾지 못하면 `Error`(데이터 손상).
  - 누적 내림차순, 동점은 공동 순위(1, 2, 2, 4), 동점 그룹은 p1→p8 순서.
- `podiumGroups(standings: Standing[]): { first: Standing[]; second: Standing[]; third: Standing[] }` — `rank`가 1·2·3인 참가자. 해당 순위가 없으면 빈 배열.

### `lib/game/storage.ts`

- `GAME_STORAGE_KEY = "pockettwin-game"`.
- `saveGame(state, storage = sessionStorage)`, `clearGame(storage = sessionStorage)`.
- `loadGame(storage = sessionStorage): GameState | null` — 키가 없거나 형식이 틀리면 `null`(호출한 화면이 키를 지우고 `/`로 보낸다). 검사 항목: JSON 파싱, `version === 1`, 참가자 8명이 p1~p8 순서이고 p1만 `isPlayer`, `themeIds`가 서로 다른 등록 주제 `ROUND_COUNT`개, `rounds.length <= ROUND_COUNT`, 각 라운드 `picks`가 등록 코디이고 라운드 안에서 중복 없음, `result`가 있으면 `rankings`가 8개이고 outfitId 집합이 그 라운드 picks와 같음, `phase`가 정의된 값. 검사는 손으로 짠 타입 가드로 한다(zod를 화면 번들에 넣지 않는다).
- `storage` 인자는 테스트용(메모리 Storage 구현)이며, 서버 렌더링 중 `sessionStorage`가 없으면 `loadGame`은 `null`, `saveGame`·`clearGame`은 아무것도 하지 않는다.

## 5. 호출 한도 기본값 (`lib/judge/battle-limit.ts`, `.env.example`, `README.md`)

- `JUDGE_RATE_LIMIT_PER_HOUR` 기본값을 20에서 30으로 바꾼다(게임 1회 = 호출 3번). 관련 테스트·문서 값도 맞춘다.

## 6. 테스트

- `drawThemes`·`drawOpponents`: 고정 난수에서 서로 다름, 샘플 주제 제외, 범위 밖 `RangeError`.
- `outfitLabel`: title 우선, 없으면 위치 기반 "코디 N".
- `createGame`: 참가자 8명 구조, 주제 3개 서로 다름, phase `matching`.
- `roundOutfitIds`: 순서, 빈자리·중복 오류.
- `computeStandings`: 라운드 1개·3개 누적, `uptoRound` 0이면 모두 0점 공동 1위, 동점 공동 순위와 p 순서, picks의 outfitId가 result에 없으면 오류. `battle-contract.json`의 `uiResponse`를 라운드 결과로 써서 실제 응답 형식으로 확인한다.
- `podiumGroups`: 동점 없음, 공동 1위 2명(2위 단 빈 배열), 공동 3위 여러 명.
- `loadGame`·`saveGame`: 왕복 저장, 각 검사 항목 위반 시 `null`, storage 없음.

## 7. 문서 (`README.md`)

- 소개 문단을 3라운드 게임으로 고친다. 진행 상황 표의 화면 행을 "`/`, `/game` 미구현"으로, 구조 표에 `data/opponents.ts`, `lib/game/`을 추가하고, 테스트 개수를 갱신한다. 다음 할 일의 화면 구현 항목은 CLAUDE.md "전체 흐름"과 "화면 구현 가이드"를 가리킨다.
- CLAUDE.md, docs/decisions.md는 수정하지 않는다(이미 갱신됨).

## 완료 조건

`npm test`, `npx tsc --noEmit`, `npm run lint`가 통과한다. `npm run build`는 샌드박스에서 실패하면 우회 설정을 넣지 말고 그대로 보고한다(아키텍트가 샌드박스 밖에서 확인한다). 실제 모델 API는 호출하지 않는다. 커밋하지 않는다.
