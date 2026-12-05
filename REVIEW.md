# REVIEW 10: loadGame이 단계(phase)와 라운드 기록의 일관성을 검사

PLAN(3라운드 게임 모듈)의 나머지는 그대로 둔다. `lib/game/storage.ts`의 `loadGame`은 필드 형식만 보고, `phase`와 `rounds`가 서로 맞는지는 보지 않는다. 예를 들어 `phase: "reveal"`인데 마지막 라운드에 `result`가 없으면 화면이 연출할 점수를 찾지 못해 깨진다. 잘못된 상태는 `null`로 돌려 화면이 키를 지우고 `/`로 보내게 한다(CLAUDE.md "새로고침·직접 접속" 표).

## 수정 (`lib/game/storage.ts`)

`isGameState` 통과 뒤 아래를 추가로 검사하고, 하나라도 어기면 `null`.

- 마지막 라운드를 뺀 모든 라운드는 `result`가 있다.
- 각 라운드 `i`의 `result.theme.id`는 `themeIds[i]`와 같다.
- `phase`별 조건 (`n = rounds.length`, 마지막 라운드 = `rounds[n-1]`):

| phase | 조건 |
|---|---|
| `matching` | `n === 0` |
| `theme` | `n` < `ROUND_COUNT`이고, `n === 0`이거나 마지막 라운드에 `result`가 있다 (다음 라운드 주제 공개 전) |
| `pick`, `judging` | `n ≥ 1`, 마지막 라운드에 `result`가 없다 |
| `reveal` | `n ≥ 1`, 마지막 라운드에 `result`가 있다 |
| `standings` | `1 ≤ n < ROUND_COUNT`, 마지막 라운드에 `result`가 있다 |
| `podium` | `n === ROUND_COUNT`, 마지막 라운드에 `result`가 있다 |

- 검사 함수는 단계 전환을 구현할 화면 코드도 쓸 수 있게 `isConsistentGameState(state: GameState): boolean`으로 export한다.

## 테스트

- 표의 각 phase에 대해 맞는 상태 1개는 통과, 조건을 어기는 상태 1개 이상은 `null`.
- 라운드 주제 불일치, 중간 라운드 `result` 누락은 `null`.
- `createGame()` 결과는 통과한다.

## 완료 조건

`npm test`, `npx tsc --noEmit`, `npm run lint`가 통과한다. `npm run build`는 샌드박스에서 실패하면 우회하지 말고 그대로 둔다. `.codex/hooks.json`은 건드리지 않는다. 커밋하지 않는다.
